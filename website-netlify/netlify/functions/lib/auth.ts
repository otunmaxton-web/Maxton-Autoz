/**
 * Shared auth helper for all /api/auth/* Netlify functions.
 * Patterns used:
 *  - Cached MongoClient on globalThis (warm function reuses)
 *  - bcryptjs (no native compile) for password hashes
 *  - jose for HS256 JWT signing
 *  - sha256 hash of refresh token persisted server-side for rotation
 *  - MongoDB-backed rate-limit (auth_attempts collection w/ TTL on expires_at)
 */
import type { HandlerEvent, HandlerResponse } from "@netlify/functions";
import bcrypt from "bcryptjs";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { SignJWT, jwtVerify } from "jose";
import { createHash, randomUUID } from "node:crypto";

export type Role = "user" | "admin";

export type PublicUser = {
  id: string;
  email: string;
  role: Role;
  name: string;
  phone: string;
  created_at: string;
};

export type UserRecord = {
  _id: ObjectId;
  email: string;
  password_hash: string;
  role: Role;
  name: string;
  phone: string;
  created_at: Date;
  refresh_token_hash: string | null;
};

type AttemptRecord = {
  key: string;
  count: number;
  window_start: Date;
  expires_at: Date;
  updated_at: Date;
};

declare global {
  // eslint-disable-next-line no-var
  var __mongoClientPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var __authIndexesReady: Promise<void> | undefined;
}

const te = new TextEncoder();

export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function isValidEmail(e: string) {
  return EMAIL_RE.test(e) && e.length <= 200;
}

export function header(event: HandlerEvent, name: string) {
  const k = Object.keys(event.headers || {}).find((h) => h.toLowerCase() === name.toLowerCase());
  return k ? event.headers?.[k] : undefined;
}

export function getClientIp(event: HandlerEvent) {
  return (
    header(event, "x-nf-client-connection-ip") ||
    header(event, "x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function parseBody<T>(event: HandlerEvent): T | null {
  if (!event.body) return null;
  const raw = event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function sha256Hex(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-auth-mode, x-seed-secret",
};

export function jsonResponse(
  statusCode: number,
  body: unknown,
  extraHeaders: Record<string, string> = {},
  cookies: string[] = [],
): HandlerResponse {
  const res: HandlerResponse = {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
  if (cookies.length) {
    (res as HandlerResponse & { multiValueHeaders?: Record<string, string[]> }).multiValueHeaders = {
      "Set-Cookie": cookies,
    };
  }
  return res;
}

export function methodNotAllowed() {
  return jsonResponse(405, { ok: false, error: "method_not_allowed" });
}

export function preflightOk() {
  return { statusCode: 204, headers: CORS, body: "" };
}

export function publicUser(
  u: Pick<UserRecord, "_id" | "email" | "role" | "name" | "phone" | "created_at">,
): PublicUser {
  return {
    id: u._id.toString(),
    email: u.email,
    role: u.role,
    name: u.name,
    phone: u.phone,
    created_at: u.created_at.toISOString(),
  };
}

function cookieStr(name: string, value: string, maxAgeSeconds: number) {
  const secure = (process.env.COOKIE_SECURE ?? (process.env.NETLIFY ? "true" : "false")) === "true";
  const sameSite = process.env.COOKIE_SAMESITE ?? "Lax";
  return [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    `SameSite=${sameSite}`,
    secure ? "Secure" : "",
    `Max-Age=${maxAgeSeconds}`,
  ].filter(Boolean).join("; ");
}

export function authCookies(accessToken: string, refreshToken: string) {
  const accessAge = Number(process.env.JWT_ACCESS_TTL_SECONDS ?? "900");
  const refreshAge = Number(process.env.JWT_REFRESH_TTL_SECONDS ?? "2592000");
  return [cookieStr("access_token", accessToken, accessAge), cookieStr("refresh_token", refreshToken, refreshAge)];
}

export function shouldUseCookieAuth(event: HandlerEvent) {
  const mode = (header(event, "x-auth-mode") || event.queryStringParameters?.auth_mode || "").toLowerCase();
  return mode === "cookie";
}

export function getCookie(event: HandlerEvent, name: string) {
  const raw = header(event, "cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function getBearerOrCookieToken(event: HandlerEvent) {
  const auth = header(event, "authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return getCookie(event, "access_token");
}

export function getRefreshTokenFromRequest(event: HandlerEvent) {
  const body = parseBody<{ refresh_token?: string }>(event);
  const fromBody = body?.refresh_token?.trim();
  if (fromBody) return fromBody;
  return getCookie(event, "refresh_token");
}

export async function getDb(): Promise<Db> {
  // Reuse cached client across warm-function invocations. If a prior connect
  // attempt FAILED, clear the cached rejected promise so the next request can
  // retry — otherwise every subsequent request would inherit the same failure.
  if (!globalThis.__mongoClientPromise) {
    const uri = env("MONGODB_URI");
    const p = new MongoClient(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 5000,  // 5s - fail fast inside the 10s Netlify timeout
      connectTimeoutMS: 5000,
      socketTimeoutMS: 8000,
      retryWrites: true,
    }).connect();
    p.catch(() => {
      // Drop the cache so the next caller retries with a fresh connection.
      if (globalThis.__mongoClientPromise === p) {
        globalThis.__mongoClientPromise = undefined;
        globalThis.__authIndexesReady = undefined;
      }
    });
    globalThis.__mongoClientPromise = p;
  }
  const client = await globalThis.__mongoClientPromise!;
  const db = client.db(process.env.MONGODB_DB || "maxton_autoz");
  if (!globalThis.__authIndexesReady) {
    globalThis.__authIndexesReady = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("auth_attempts").createIndex({ key: 1 }, { unique: true }),
      db.collection("auth_attempts").createIndex({ expires_at: 1 }, { expireAfterSeconds: 0 }),
    ]).then(() => undefined).catch((err) => {
      console.error("[auth] index create failed:", err);
    });
  }
  await globalThis.__authIndexesReady;
  return db;
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  return db.collection<UserRecord>("users").findOne({ email: normalizeEmail(email) });
}

export async function getUserById(id: string) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  return db.collection<UserRecord>("users").findOne({ _id: new ObjectId(id) });
}

export async function bcryptHashPassword(password: string) {
  // bcrypt has a 72-byte input limit; reject longer strings.
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("Password is too long (max 72 bytes).");
  }
  const rounds = Number(process.env.BCRYPT_ROUNDS ?? "12");
  return bcrypt.hash(password, rounds);
}

export async function bcryptComparePassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

async function signJwt(secret: string, payload: Record<string, unknown>, expSeconds: number) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(Math.floor(Date.now() / 1000))
    .setExpirationTime(expSeconds)
    .sign(te.encode(secret));
}

export async function issueAccessToken(
  u: Pick<UserRecord, "_id" | "email" | "role" | "name" | "phone">,
) {
  const ttl = Number(process.env.JWT_ACCESS_TTL_SECONDS ?? "900");
  return signJwt(
    env("JWT_SECRET"),
    { typ: "access", sub: u._id.toString(), email: u.email, role: u.role, name: u.name, phone: u.phone },
    Math.floor(Date.now() / 1000) + ttl,
  );
}

export async function issueRefreshToken(
  u: Pick<UserRecord, "_id" | "email" | "role">,
) {
  const ttl = Number(process.env.JWT_REFRESH_TTL_SECONDS ?? "2592000");
  const jti = randomUUID();
  return signJwt(
    env("JWT_REFRESH_SECRET"),
    { typ: "refresh", sub: u._id.toString(), email: u.email, role: u.role, jti },
    Math.floor(Date.now() / 1000) + ttl,
  );
}

export async function issueResetToken(email: string) {
  const ttl = Number(process.env.JWT_RESET_TTL_SECONDS ?? "900");
  return signJwt(
    env("JWT_RESET_SECRET"),
    { typ: "reset_password", email: normalizeEmail(email) },
    Math.floor(Date.now() / 1000) + ttl,
  );
}

export async function verifyAccessToken(token: string) {
  const { payload } = await jwtVerify(token, te.encode(env("JWT_SECRET")));
  if (payload.typ !== "access") throw new Error("Invalid access token");
  return payload;
}

export async function verifyRefreshToken(token: string) {
  const { payload } = await jwtVerify(token, te.encode(env("JWT_REFRESH_SECRET")));
  if (payload.typ !== "refresh") throw new Error("Invalid refresh token");
  return payload;
}

export async function verifyResetToken(token: string) {
  const { payload } = await jwtVerify(token, te.encode(env("JWT_RESET_SECRET")));
  if (payload.typ !== "reset_password") throw new Error("Invalid reset token");
  return payload;
}

export async function issueTokenPair(
  u: Pick<UserRecord, "_id" | "email" | "role" | "name" | "phone">,
) {
  const [accessToken, refreshToken] = await Promise.all([issueAccessToken(u), issueRefreshToken(u)]);
  return { accessToken, refreshToken, refreshTokenHash: sha256Hex(refreshToken) };
}

export function rateKey(event: HandlerEvent, email: string, action: string) {
  return `${getClientIp(event)}:${normalizeEmail(email)}:${action}`;
}

export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const db = await getDb();
  const col = db.collection<AttemptRecord>("auth_attempts");
  const now = new Date();
  const existing = await col.findOne({ key });
  if (!existing || existing.expires_at.getTime() <= now.getTime()) {
    await col.updateOne(
      { key },
      {
        $set: {
          key,
          count: 1,
          window_start: now,
          expires_at: new Date(now.getTime() + windowSeconds * 1000),
          updated_at: now,
        },
      },
      { upsert: true },
    );
    return { ok: true as const, remaining: limit - 1 };
  }
  if (existing.count >= limit) {
    return {
      ok: false as const,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.expires_at.getTime() - now.getTime()) / 1000)),
    };
  }
  await col.updateOne({ key }, { $inc: { count: 1 }, $set: { updated_at: now } });
  return { ok: true as const, remaining: limit - existing.count - 1 };
}

export async function clearRateLimit(key: string) {
  const db = await getDb();
  await db.collection("auth_attempts").deleteOne({ key });
}

export function authResponse(
  user: PublicUser,
  tokens: { accessToken: string; refreshToken: string },
  cookieMode: boolean,
) {
  const body: Record<string, unknown> = {
    ok: true,
    token_type: "Bearer",
    user,
    auth_mode: cookieMode ? "cookie" : "bearer",
  };
  if (!cookieMode) {
    body.access_token = tokens.accessToken;
    body.refresh_token = tokens.refreshToken;
  }
  return jsonResponse(
    200,
    body,
    {},
    cookieMode ? authCookies(tokens.accessToken, tokens.refreshToken) : [],
  );
}

/** Resolve authenticated user (and optionally enforce admin) from request. */
export async function requireAuth(event: HandlerEvent, opts: { admin?: boolean } = {}) {
  const token = getBearerOrCookieToken(event);
  if (!token) return { error: jsonResponse(401, { ok: false, error: "unauthenticated" }) };
  try {
    const payload = await verifyAccessToken(token);
    const sub = String(payload.sub || "");
    const user = await getUserById(sub);
    if (!user) return { error: jsonResponse(401, { ok: false, error: "unauthenticated" }) };
    if (opts.admin && user.role !== "admin") {
      return { error: jsonResponse(403, { ok: false, error: "forbidden" }) };
    }
    return { user, payload };
  } catch {
    return { error: jsonResponse(401, { ok: false, error: "unauthenticated" }) };
  }
}

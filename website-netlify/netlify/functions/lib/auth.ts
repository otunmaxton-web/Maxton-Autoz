/**
 * Shared auth helper for all /api/auth/* Netlify functions.
 *
 * Persistence: Netlify Database (managed Postgres) via Drizzle ORM. Previously
 * this used an external MongoDB instance; that dependency has been removed in
 * favour of the platform-native database (see db/schema.ts).
 *
 * Patterns used:
 *  - bcryptjs (no native compile) for password hashes
 *  - jose for HS256 JWT signing (access / refresh / reset)
 *  - sha256 hash of refresh token persisted server-side for rotation + reuse detection
 *  - Postgres-backed rate-limit (auth_attempts table, expiry checked in code)
 */
import type { HandlerEvent, HandlerResponse } from "@netlify/functions";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../../db/index.js";
import { users, authAttempts } from "../../../db/schema.js";

export type Role = "user" | "admin";

/** A row from the users table (Drizzle inferred). */
export type UserRecord = typeof users.$inferSelect;

export type PublicUser = {
  id: string;
  email: string;
  role: Role;
  name: string;
  phone: string;
  must_change_password: boolean;
  email_verified: boolean;
  created_at: string;
};

const te = new TextEncoder();

/**
 * Resolve an env var, with optional alias fallbacks. The first env var name
 * that resolves to a non-empty string wins. Throws a friendly `Missing env var`
 * error (caught by wrapHandler -> 503 JSON) if none of them are set.
 *
 * Convention used by the JWT helpers below:
 *  - JWT_SECRET / AUTH_SECRET / NEXTAUTH_SECRET   (any one works for access JWT)
 *  - JWT_REFRESH_SECRET                            (refresh JWT — falls back to AUTH_SECRET + "/refresh")
 *  - JWT_RESET_SECRET                              (reset JWT  — falls back to AUTH_SECRET + "/reset")
 */
export function env(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

/** Resolve from a list of env var names; throw if none set. */
export function envAny(names: string[], fallback?: string): string {
  for (const n of names) {
    const v = process.env[n];
    if (v) return v;
  }
  if (fallback) return fallback;
  throw new Error(`Missing env var: any of ${names.join(", ")}`);
}

/** Master secret that several JWT signing keys derive from. */
function authSecret(): string {
  return envAny(["JWT_SECRET", "AUTH_SECRET", "NEXTAUTH_SECRET"]);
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
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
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

export function publicUser(u: UserRecord): PublicUser {
  return {
    id: String(u.id),
    email: u.email,
    role: (u.role as Role) ?? "user",
    name: u.name,
    phone: u.phone,
    must_change_password: !!u.mustChangePassword,
    email_verified: !!u.emailVerified,
    created_at: (u.createdAt instanceof Date ? u.createdAt : new Date(u.createdAt)).toISOString(),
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

/** Re-export the shared Drizzle client + schema so data functions reuse one pool. */
export { db } from "../../../db/index.js";
export * as schema from "../../../db/schema.js";

export async function getUserByEmail(email: string): Promise<UserRecord | null> {
  const rows = await db.select().from(users).where(eq(users.email, normalizeEmail(email))).limit(1);
  return rows[0] ?? null;
}

export async function getUserById(id: string | number): Promise<UserRecord | null> {
  const numId = typeof id === "number" ? id : Number(id);
  if (!Number.isInteger(numId) || numId <= 0) return null;
  const rows = await db.select().from(users).where(eq(users.id, numId)).limit(1);
  return rows[0] ?? null;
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

/** Minimal shape every token issuer needs. */
type TokenUser = { id: number; email: string; role: string; name?: string; phone?: string };

export async function issueAccessToken(u: TokenUser) {
  const ttl = Number(process.env.JWT_ACCESS_TTL_SECONDS ?? "900");
  return signJwt(
    authSecret(),
    { typ: "access", sub: String(u.id), email: u.email, role: u.role, name: u.name ?? "", phone: u.phone ?? "" },
    Math.floor(Date.now() / 1000) + ttl,
  );
}

export async function issueRefreshToken(u: TokenUser) {
  const ttl = Number(process.env.JWT_REFRESH_TTL_SECONDS ?? "2592000");
  const jti = randomUUID();
  return signJwt(
    envAny(["JWT_REFRESH_SECRET"], authSecret() + "/refresh"),
    { typ: "refresh", sub: String(u.id), email: u.email, role: u.role, jti },
    Math.floor(Date.now() / 1000) + ttl,
  );
}

export async function issueResetToken(email: string) {
  const ttl = Number(process.env.JWT_RESET_TTL_SECONDS ?? "900");
  return signJwt(
    envAny(["JWT_RESET_SECRET"], authSecret() + "/reset"),
    { typ: "reset_password", email: normalizeEmail(email) },
    Math.floor(Date.now() / 1000) + ttl,
  );
}

/**
 * Email-verification token. Stateless JWT signed with a derived secret so we
 * don't need yet another env var. 24h TTL is the industry norm -- long enough
 * for a user to click the link, short enough that a leaked link auto-expires.
 */
export async function issueVerifyEmailToken(email: string, userId: number) {
  const ttl = Number(process.env.JWT_VERIFY_TTL_SECONDS ?? "86400"); // 24h default
  return signJwt(
    envAny(["JWT_VERIFY_SECRET"], authSecret() + "/verify"),
    { typ: "verify_email", email: normalizeEmail(email), sub: String(userId) },
    Math.floor(Date.now() / 1000) + ttl,
  );
}

export async function verifyAccessToken(token: string) {
  const { payload } = await jwtVerify(token, te.encode(authSecret()));
  if (payload.typ !== "access") throw new Error("Invalid access token");
  return payload;
}

export async function verifyRefreshToken(token: string) {
  const { payload } = await jwtVerify(token, te.encode(envAny(["JWT_REFRESH_SECRET"], authSecret() + "/refresh")));
  if (payload.typ !== "refresh") throw new Error("Invalid refresh token");
  return payload;
}

export async function verifyResetToken(token: string) {
  const { payload } = await jwtVerify(token, te.encode(envAny(["JWT_RESET_SECRET"], authSecret() + "/reset")));
  if (payload.typ !== "reset_password") throw new Error("Invalid reset token");
  return payload;
}

export async function verifyVerifyEmailToken(token: string) {
  const { payload } = await jwtVerify(
    token,
    te.encode(envAny(["JWT_VERIFY_SECRET"], authSecret() + "/verify")),
  );
  if (payload.typ !== "verify_email") throw new Error("Invalid verification token");
  return payload;
}

export async function issueTokenPair(u: TokenUser) {
  const [accessToken, refreshToken] = await Promise.all([issueAccessToken(u), issueRefreshToken(u)]);
  return { accessToken, refreshToken, refreshTokenHash: sha256Hex(refreshToken) };
}

export function rateKey(event: HandlerEvent, email: string, action: string) {
  return `${getClientIp(event)}:${normalizeEmail(email)}:${action}`;
}

export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const now = new Date();
  const rows = await db.select().from(authAttempts).where(eq(authAttempts.key, key)).limit(1);
  const existing = rows[0];
  if (!existing || existing.expiresAt.getTime() <= now.getTime()) {
    const expiresAt = new Date(now.getTime() + windowSeconds * 1000);
    await db
      .insert(authAttempts)
      .values({ key, count: 1, windowStart: now, expiresAt, updatedAt: now })
      .onConflictDoUpdate({
        target: authAttempts.key,
        set: { count: 1, windowStart: now, expiresAt, updatedAt: now },
      });
    return { ok: true as const, remaining: limit - 1 };
  }
  if (existing.count >= limit) {
    return {
      ok: false as const,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.expiresAt.getTime() - now.getTime()) / 1000)),
    };
  }
  await db
    .update(authAttempts)
    .set({ count: sql`${authAttempts.count} + 1`, updatedAt: now })
    .where(eq(authAttempts.key, key));
  return { ok: true as const, remaining: limit - existing.count - 1 };
}

export async function clearRateLimit(key: string) {
  await db.delete(authAttempts).where(eq(authAttempts.key, key));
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

/** Persist the rotated refresh-token hash (or null to revoke) for a user. */
export async function setRefreshTokenHash(userId: number, hash: string | null) {
  await db.update(users).set({ refreshTokenHash: hash }).where(eq(users.id, userId));
}

export { and, eq, sql };

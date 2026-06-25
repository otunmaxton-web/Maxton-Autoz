import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  authResponse, bcryptHashPassword, clearRateLimit, getDb, isValidEmail,
  jsonResponse, methodNotAllowed, normalizeEmail, parseBody, preflightOk, publicUser,
  rateKey, rateLimit, shouldUseCookieAuth, issueTokenPair,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = parseBody<{ name?: string; email?: string; password?: string; phone?: string }>(event);
  const name = String(body?.name ?? "").trim();
  const email = normalizeEmail(String(body?.email ?? ""));
  const password = String(body?.password ?? "");
  const phone = String(body?.phone ?? "").trim();

  if (!name || name.length > 120) return jsonResponse(400, { ok: false, error: "invalid_name" });
  if (!isValidEmail(email)) return jsonResponse(400, { ok: false, error: "invalid_email" });
  if (!phone || phone.length > 40) return jsonResponse(400, { ok: false, error: "invalid_phone" });
  if (password.length < 8 || password.length > 72) return jsonResponse(400, { ok: false, error: "password_too_weak" });

  const key = rateKey(event, email, "register");
  const limit = await rateLimit(key, 5, 15 * 60);
  if (!limit.ok) return jsonResponse(429, { ok: false, error: "rate_limited", retry_after: limit.retryAfterSeconds });

  const db = await getDb();
  const users = db.collection("users");
  if (await users.findOne({ email })) return jsonResponse(409, { ok: false, error: "email_in_use" });

  const password_hash = await bcryptHashPassword(password);
  const created_at = new Date();
  const insert = await users.insertOne({
    email, password_hash, role: "user", name, phone, created_at, refresh_token_hash: null,
  });
  const user = { _id: insert.insertedId, email, role: "user" as const, name, phone, created_at };
  const tokens = await issueTokenPair(user);
  await users.updateOne({ _id: insert.insertedId }, { $set: { refresh_token_hash: tokens.refreshTokenHash } });
  await clearRateLimit(key);
  console.log(`[auth] register ${email} -> ${insert.insertedId}`);
  return authResponse(publicUser(user), tokens, shouldUseCookieAuth(event));
};

export const handler = wrapHandler(inner);

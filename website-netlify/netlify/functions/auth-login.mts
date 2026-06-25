import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  authResponse, bcryptComparePassword, clearRateLimit, db, schema, getClientIp, getUserByEmail,
  header, isValidEmail, jsonResponse, methodNotAllowed, normalizeEmail, parseBody, preflightOk,
  publicUser, rateKey, rateLimit, shouldUseCookieAuth, issueTokenPair, setRefreshTokenHash,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = parseBody<{ email?: string; password?: string }>(event);
  const email = normalizeEmail(String(body?.email ?? ""));
  const password = String(body?.password ?? "");

  if (!isValidEmail(email)) return jsonResponse(400, { ok: false, error: "invalid_email" });
  if (!password) return jsonResponse(400, { ok: false, error: "password_required" });

  const key = rateKey(event, email, "login");
  const limit = await rateLimit(key, 10, 15 * 60);
  if (!limit.ok) return jsonResponse(429, { ok: false, error: "rate_limited", retry_after: limit.retryAfterSeconds });

  const user = await getUserByEmail(email);
  if (!user) return jsonResponse(401, { ok: false, error: "invalid_credentials" });

  const ok = await bcryptComparePassword(password, user.passwordHash);
  if (!ok) return jsonResponse(401, { ok: false, error: "invalid_credentials" });

  const tokens = await issueTokenPair(user);
  await setRefreshTokenHash(user.id, tokens.refreshTokenHash);
  await clearRateLimit(key);

  // Audit log every admin sign-in.
  if (user.role === "admin") {
    try {
      await db.insert(schema.adminLogins).values({
        userId: String(user.id),
        email: user.email,
        name: user.name,
        role: user.role,
        ip: getClientIp(event),
        userAgent: (header(event, "user-agent") || "").slice(0, 240),
      });
    } catch (err) {
      console.error("[auth] admin_login audit insert failed", err);
    }
  }

  console.log(`[auth] login ${email} role=${user.role}`);
  return authResponse(publicUser(user), tokens, shouldUseCookieAuth(event));
};

export const handler = wrapHandler(inner);

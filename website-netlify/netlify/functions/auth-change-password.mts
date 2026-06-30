/**
 * POST /api/auth/change-password -- authenticated password change.
 * Body: { current_password, new_password }
 *
 * Used for the forced password change after an admin's first sign-in
 * (must_change_password) and for any user changing their password while signed
 * in. On success it clears must_change_password and rotates the refresh token so
 * other sessions are revoked; returns a fresh token pair.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  authResponse, bcryptComparePassword, bcryptHashPassword, db, schema, getClientIp, jsonResponse,
  methodNotAllowed, parseBody, preflightOk, publicUser, rateLimit, requireAuth, shouldUseCookieAuth,
  issueTokenPair, eq,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  // Per-IP throttle BEFORE auth so unauthenticated spam can't burn CPU on bcrypt.
  const rl = await rateLimit(`change-pw:${getClientIp(event)}`, 10, 15 * 60);
  if (!rl.ok) {
    return jsonResponse(429, { ok: false, error: "rate_limited", retry_after: rl.retryAfterSeconds });
  }

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const user = auth.user;

  const body = parseBody<{ current_password?: string; new_password?: string }>(event);
  const current = String(body?.current_password ?? "");
  const next = String(body?.new_password ?? "");

  if (!current) return jsonResponse(400, { ok: false, error: "password_required" });
  if (next.length < 8 || next.length > 72) return jsonResponse(400, { ok: false, error: "password_too_weak" });

  const ok = await bcryptComparePassword(current, user.passwordHash);
  if (!ok) return jsonResponse(401, { ok: false, error: "invalid_credentials" });
  if (current === next) return jsonResponse(400, { ok: false, error: "password_unchanged" });

  const password_hash = await bcryptHashPassword(next);
  const tokens = await issueTokenPair(user);
  await db
    .update(schema.users)
    .set({ passwordHash: password_hash, mustChangePassword: false, refreshTokenHash: tokens.refreshTokenHash })
    .where(eq(schema.users.id, user.id));

  console.log(`[auth] password_changed id=${user.id} email=${user.email}`);
  const updated = { ...user, passwordHash: password_hash, mustChangePassword: false };
  return authResponse(publicUser(updated), tokens, shouldUseCookieAuth(event));
};

export const handler = wrapHandler(inner);

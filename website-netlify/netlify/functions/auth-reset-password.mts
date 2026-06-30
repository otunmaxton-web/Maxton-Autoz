import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  bcryptHashPassword, db, schema, getUserByEmail, jsonResponse, methodNotAllowed, parseBody,
  preflightOk, verifyResetToken, eq, rateLimit, getClientIp,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  // Brute-force guard: 10 attempts per IP per 15 minutes.
  const rl = await rateLimit(`reset:${getClientIp(event)}`, 10, 15 * 60);
  if (!rl.ok) {
    return jsonResponse(429, { ok: false, error: "rate_limited", retry_after: rl.retryAfterSeconds });
  }

  const body = parseBody<{ reset_token?: string; new_password?: string }>(event);
  const token = String(body?.reset_token ?? "").trim();
  const newPassword = String(body?.new_password ?? "");
  if (!token) return jsonResponse(400, { ok: false, error: "reset_token_required" });
  if (newPassword.length < 8 || newPassword.length > 72) {
    return jsonResponse(400, { ok: false, error: "password_too_weak" });
  }

  try {
    const payload = await verifyResetToken(token);
    const email = String(payload.email || "");
    const user = await getUserByEmail(email);
    if (!user) return jsonResponse(400, { ok: false, error: "invalid_reset" });
    const password_hash = await bcryptHashPassword(newPassword);
    // Reset password, clear the forced-change flag, and revoke existing sessions.
    await db
      .update(schema.users)
      .set({ passwordHash: password_hash, refreshTokenHash: null, mustChangePassword: false })
      .where(eq(schema.users.id, user.id));
    console.log(`[auth] password_reset_complete email=${email}`);
    return jsonResponse(200, { ok: true, message: "Password updated. Please sign in." });
  } catch {
    return jsonResponse(400, { ok: false, error: "invalid_reset" });
  }
};

export const handler = wrapHandler(inner);

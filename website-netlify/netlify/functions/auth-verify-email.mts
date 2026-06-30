/**
 * POST /api/auth/verify-email
 *
 * Body: { token: string }
 *
 * Verifies the JWT from /api/auth/send-verification, marks the user's email
 * as verified, and returns the public user payload.
 *
 * Idempotent -- replaying the same token after verification still returns 200.
 * No auth required (token IS the auth -- it's signed by us and proves the
 * user's email address ownership when they clicked the link).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import {
  CORS,
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  parseBody,
  preflightOk,
  verifyVerifyEmailToken,
  publicUser,
  rateLimit,
  getClientIp,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  // 20 verification attempts per IP per 15 minutes — prevents token enumeration.
  const rl = await rateLimit(`verify-email:${getClientIp(event)}`, 20, 15 * 60);
  if (!rl.ok) {
    return jsonResponse(429, { ok: false, error: "rate_limited", retry_after: rl.retryAfterSeconds });
  }

  const body = parseBody<{ token?: string }>(event) || {};
  const token = typeof body.token === "string" ? body.token.trim() : "";
  if (!token) return jsonResponse(400, { ok: false, error: "token_required" });

  let payload: { sub?: string; email?: string };
  try {
    payload = await verifyVerifyEmailToken(token) as { sub?: string; email?: string };
  } catch {
    return jsonResponse(400, { ok: false, error: "invalid_or_expired_token" });
  }

  const userId = Number(payload.sub);
  if (!userId) return jsonResponse(400, { ok: false, error: "invalid_token_payload" });

  const rows = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  const u = rows[0];
  if (!u) return jsonResponse(404, { ok: false, error: "user_not_found" });
  // Ensure the token's claimed email still matches the row (covers email rotation).
  if (payload.email && payload.email !== u.email) {
    return jsonResponse(409, { ok: false, error: "email_changed_since_token_issued" });
  }

  if (!u.emailVerified) {
    await db.update(schema.users)
      .set({ emailVerified: true })
      .where(eq(schema.users.id, userId));
    log.info("email-verified", { event, user: String(userId) });
  }

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", ...CORS },
    body: JSON.stringify({
      ok: true,
      verified: true,
      user: publicUser({ ...u, emailVerified: true }),
    }),
  };
};

export const handler = wrapHandler(inner);

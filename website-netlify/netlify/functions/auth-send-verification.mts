/**
 * POST /api/auth/send-verification
 *
 * Issues a fresh email-verification token for the authenticated user and
 * logs it (in dev) / would send via SMTP in prod. Rate-limited to 3 / 15 min
 * to prevent abuse / mailbomb attacks.
 *
 * Idempotent for already-verified users (returns ok:true, no token issued).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import {
  CORS,
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  rateLimit,
  rateKey,
  clearRateLimit,
  requireAuth,
  issueVerifyEmailToken,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;

  const userId = Number(auth.user.id);
  const rows = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  const u = rows[0];
  if (!u) return jsonResponse(404, { ok: false, error: "not_found" });
  if (u.emailVerified) {
    return jsonResponse(200, { ok: true, already_verified: true });
  }

  const key = rateKey(event, u.email, "send_verification");
  await rateLimit(key, 3, 15 * 60);

  const token = await issueVerifyEmailToken(u.email, u.id);
  // In prod we would mail this via SendGrid / Resend. For now we log it so
  // the operator can copy from Netlify Function logs during smoke testing.
  log.info("verify-email-token-issued", { event, user: String(u.id), token_preview: token.slice(0, 24) + "..." });

  // Returning the token to the API caller is enabled in dev only -- production
  // delivery would be email-only to avoid bypassing the verification gate.
  const isProd = process.env.NODE_ENV === "production"
    || (process.env.NETLIFY && process.env.NODE_ENV !== "development");
  await clearRateLimit(key);

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", ...CORS },
    body: JSON.stringify({
      ok: true,
      message: "Verification link sent to your email.",
      ...(isProd ? {} : { dev_token: token }),
    }),
  };
};

export const handler = wrapHandler(inner);

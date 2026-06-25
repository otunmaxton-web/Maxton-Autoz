import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  clearRateLimit, getUserByEmail, jsonResponse, methodNotAllowed,
  normalizeEmail, parseBody, preflightOk, rateKey, rateLimit, issueResetToken,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = parseBody<{ email?: string }>(event);
  const email = normalizeEmail(String(body?.email ?? ""));
  if (!email) return jsonResponse(400, { ok: false, error: "email_required" });

  const key = rateKey(event, email, "forgot-password");
  const limit = await rateLimit(key, 3, 15 * 60);
  if (!limit.ok) return jsonResponse(429, { ok: false, error: "rate_limited", retry_after: limit.retryAfterSeconds });

  const user = await getUserByEmail(email);
  if (user) {
    const resetToken = await issueResetToken(email);
    const base = process.env.PUBLIC_SITE_URL || "https://maxtonautoz.com";
    const url = `${base}/reset-password?token=${encodeURIComponent(resetToken)}`;
    // TODO: Send via SendGrid when SENDGRID_API_KEY present (mirrors contact.mts pattern).
    console.log(`[auth] PASSWORD_RESET email=${email} url=${url}`);
  }
  await clearRateLimit(key);
  // Always return success to avoid email enumeration.
  return jsonResponse(200, { ok: true, message: "If an account exists, a reset link has been issued." });
};

export const handler = wrapHandler(inner);

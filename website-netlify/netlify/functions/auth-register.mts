import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  authResponse, bcryptHashPassword, clearRateLimit, db, schema, isValidEmail,
  jsonResponse, methodNotAllowed, normalizeEmail, parseBody, preflightOk, publicUser,
  rateKey, rateLimit, shouldUseCookieAuth, issueTokenPair, setRefreshTokenHash, eq,
  issueVerifyEmailToken,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = parseBody<{ name?: string; first_name?: string; last_name?: string; email?: string; password?: string; phone?: string }>(event);
  // Accept either a single `name` or a first/last name pair.
  const composedName = [String(body?.first_name ?? "").trim(), String(body?.last_name ?? "").trim()].filter(Boolean).join(" ");
  const name = (String(body?.name ?? "").trim() || composedName).trim();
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

  // Reject duplicate registration up-front (the unique index is the hard guarantee).
  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email)).limit(1);
  if (existing.length) return jsonResponse(409, { ok: false, error: "email_in_use" });

  const password_hash = await bcryptHashPassword(password);
  let inserted: typeof schema.users.$inferSelect;
  try {
    const rows = await db
      .insert(schema.users)
      .values({ email, passwordHash: password_hash, role: "user", name, phone, mustChangePassword: false, refreshTokenHash: null })
      .returning();
    inserted = rows[0];
  } catch (err) {
    // Unique-violation race -> friendly duplicate response.
    if (/duplicate key value|23505/.test(String((err as { message?: string })?.message ?? err))) {
      return jsonResponse(409, { ok: false, error: "email_in_use" });
    }
    throw err;
  }

  const tokens = await issueTokenPair(inserted);
  await setRefreshTokenHash(inserted.id, tokens.refreshTokenHash);
  await clearRateLimit(key);
  console.log(`[auth] register ${email} -> id=${inserted.id}`);

  // Issue a verification token on signup. In dev/preview we log it for QA;
  // in production this would be delivered exclusively via SMTP. We don't fail
  // signup if token issuance has a transient issue -- the user can request a
  // fresh one from /api/auth/send-verification.
  try {
    const verifyToken = await issueVerifyEmailToken(inserted.email, inserted.id);
    log.info("verify-email-token-issued-on-register", {
      event,
      user: String(inserted.id),
      token_preview: verifyToken.slice(0, 24) + "...",
    });
  } catch (e) {
    log.warn("verify-email-token-issue-failed", { event, error: (e as Error).message });
  }

  // Frontend signs the user in automatically using the returned tokens.
  return authResponse(publicUser(inserted), tokens, shouldUseCookieAuth(event));
};

export const handler = wrapHandler(inner);

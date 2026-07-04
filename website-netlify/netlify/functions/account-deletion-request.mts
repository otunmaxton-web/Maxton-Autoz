/**
 * POST /api/account/deletion-request
 *
 * Public, unauthenticated form submission. Filed by visitors to the public
 * /delete-account page — typically users who've lost access to their
 * account and can't self-serve delete via the app.
 *
 * The row lands in `account_deletion_requests` with status='pending' and
 * an admin approves it via the admin dashboard.
 *
 * Security:
 *   - Rate-limited by IP+email: 3 submissions per hour.
 *   - Honeypot field 'company' — if filled, silently 200 without storing.
 *   - CORS + method-guarded via preflightOk/methodNotAllowed.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  rateLimit,
  rateKey,
  getClientIp,
  header,
  normalizeEmail,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { sendEmail, SUPPORT_EMAIL_TO } from "./lib/email";

function str(v: unknown, max = 500) {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  let body: any = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { ok: false, error: "invalid_json" });
  }

  const name = str(body.name, 120);
  const emailRaw = str(body.email, 200);
  const phone = str(body.phone, 40);
  const reason = str(body.reason, 1000);
  const honeypot = str(body.company, 200);

  // Honeypot — silently succeed so bots don't retry with tweaks.
  if (honeypot) return jsonResponse(200, { ok: true, submitted: true });

  if (!name || !emailRaw) {
    return jsonResponse(400, { ok: false, error: "missing_fields" });
  }
  const email = normalizeEmail(emailRaw);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(400, { ok: false, error: "invalid_email" });
  }

  // 3 submissions / hour per (IP + email).
  const rl = await rateLimit(rateKey(event, email, "account.deletion_request"), 3, 3600);
  if (!rl.ok) {
    return jsonResponse(429, {
      ok: false,
      error: "rate_limited",
      retry_after_seconds: rl.retryAfterSeconds,
    });
  }

  // If this email matches a real user, capture the user id so the admin
  // can act on it without a lookup.
  const existingUser = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(eq(schema.users.email, email))
    .limit(1);
  const userId = existingUser[0]?.id ?? null;

  const inserted = await db
    .insert(schema.accountDeletionRequests)
    .values({
      userId: userId ?? null,
      name,
      email,
      phone,
      reason,
      status: "pending",
      ipAddress: getClientIp(event),
      userAgent: header(event, "user-agent") || null,
    })
    .returning({ id: schema.accountDeletionRequests.id, createdAt: schema.accountDeletionRequests.createdAt });

  const row = inserted[0];

  // Send confirmation to submitter (non-blocking).
  void sendEmail({
    to: email,
    subject: "We received your account deletion request — Maxton Autoz",
    text:
`Hi ${name},

We received your request to delete your Maxton Autoz account (${email}).
Our team will review it within 72 hours and follow up if we need to verify your identity.

What happens next
  1. We verify the request came from the account owner.
  2. We permanently delete your profile, vehicles, mechanic data and preferences.
  3. Past booking / quote rows are anonymised (we drop your name, email and phone).
  4. You receive a final confirmation email.

If you didn't request this, ignore this email — no changes will be made.

Reference: DEL-${row?.id ?? "?"}
— The Maxton Autoz team
https://maxtonautoz.com`,
  });

  // Notify support inbox (non-blocking).
  void sendEmail({
    to: SUPPORT_EMAIL_TO,
    subject: `[Deletion request] DEL-${row?.id ?? "?"} — ${email}`,
    text:
`New account-deletion request filed on the public form.

  Ref: DEL-${row?.id ?? "?"}
  Name: ${name}
  Email: ${email}
  Phone: ${phone || "(not provided)"}
  Existing user id: ${userId ?? "(no match)"}
  IP: ${getClientIp(event)}
  UA: ${header(event, "user-agent") || ""}

Reason:
${reason || "(no reason given)"}

Review + approve in the admin dashboard:
https://maxtonautoz.com/admin/deletion-requests`,
  });

  return jsonResponse(200, { ok: true, request_id: row?.id ?? null });
};

export const handler = wrapHandler(inner);

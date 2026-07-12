/**
 * DELETE /api/users/me  (alias: DELETE /api/account/delete)
 *
 * Self-service account deletion. Required by:
 *   - Apple App Store guideline 5.1.1(v)
 *   - Google Play "User data" policy
 *
 * Flow:
 *   1. Verify Bearer/cookie JWT.
 *   2. Rate-limit (5 attempts / 15 min per IP+email+action) so a stolen token
 *      can't wipe accounts en-masse.
 *   3. If body includes { password }, re-verify it against passwordHash to
 *      prevent a leaked short-lived access token from being enough to delete.
 *      Callers without a passwordHash (Google-OAuth users) can skip the field.
 *   4. Anonymise bookings + quote_requests PII (keep financial rows).
 *   5. Hard-delete vehicles, mechanic profile, refresh tokens, user row.
 *   6. Fire-and-forget: audit-log + confirmation email.
 *
 * The frontend MUST call `signOut()` immediately after a 2xx.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  requireAuth,
  bcryptComparePassword,
  rateLimit,
  rateKey,
  getClientIp,
  header,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { logAdminAction } from "./lib/admin-audit";
import { sendEmail, SUPPORT_EMAIL_TO } from "./lib/email";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "DELETE") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;

  const uidNum = Number(auth.user.id);
  if (!Number.isFinite(uidNum)) return jsonResponse(400, { ok: false, error: "invalid_user" });
  const uidText = String(uidNum);

  // --- Rate-limit: 5 delete attempts per 15 min per (IP + email) ------------
  const rl = await rateLimit(rateKey(event, auth.user.email || "", "account.delete"), 5, 900);
  if (!rl.ok) {
    return jsonResponse(429, {
      ok: false,
      error: "rate_limited",
      retry_after_seconds: rl.retryAfterSeconds,
    });
  }

  // --- Password re-verification (skip if the account has no password ----
  //     hash, e.g. pure Google-OAuth users). --------------------------
  let body: { password?: string } = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    body = {};
  }

  // Reload the user with passwordHash. `auth.user` may be the PublicUser shape.
  const rows = await db
    .select({ id: schema.users.id, passwordHash: schema.users.passwordHash })
    .from(schema.users)
    .where(eq(schema.users.id, uidNum))
    .limit(1);
  const full = rows[0];
  if (!full) return jsonResponse(401, { ok: false, error: "unauthenticated" });

  if (full.passwordHash) {
    const supplied = typeof body.password === "string" ? body.password : "";
    if (!supplied) {
      return jsonResponse(400, { ok: false, error: "password_required" });
    }
    const good = await bcryptComparePassword(supplied, full.passwordHash);
    if (!good) {
      return jsonResponse(401, { ok: false, error: "invalid_password" });
    }
  }

  // --- Anonymise PII on rows we keep (bookings / quotes carry financial info) --
  const anonEmail = `deleted+${uidNum}@maxton.local`;
  const anonName = "Deleted User";
  const originalEmail = auth.user.email || "";
  const originalName = (auth.user as any).name || "";

  await db
    .update(schema.bookings)
    .set({ name: anonName, email: anonEmail, phone: "" })
    .where(eq(schema.bookings.userId, uidText));

  await db
    .update(schema.quoteRequests)
    .set({ name: anonName, email: anonEmail, phone: "" })
    .where(eq(schema.quoteRequests.userId, uidText));

  // --- Hard-delete PII-only rows -----------------------------------------
  await db.delete(schema.vehicles).where(eq(schema.vehicles.userId, uidText));

  // --- Professional (Service Pro) data -------------------------------------
  // Spec: delete/anonymise personal data + documents + availability, but
  // PRESERVE financial records (wallet, transactions, withdrawals) and
  // completed jobs for compliance. The mechanics row is therefore kept and
  // marked status='deleted' (not hard-deleted) so job/wallet history stays
  // consistent; KYC documents are hard-deleted (raw PII).
  const mechRows = await db
    .select({ id: schema.mechanics.id })
    .from(schema.mechanics)
    .where(eq(schema.mechanics.userId, uidNum))
    .limit(1);
  if (mechRows[0]) {
    const mechId = mechRows[0].id;
    await db.delete(schema.professionalDocuments).where(eq(schema.professionalDocuments.mechanicId, mechId));
    try {
      await db.delete(schema.professionalProfiles).where(eq(schema.professionalProfiles.mechanicId, mechId));
    } catch { /* profile table may not exist on old envs */ }
    await db
      .update(schema.mechanics)
      .set({ status: "deleted", online: false })
      .where(eq(schema.mechanics.id, mechId));
  }

  // --- Delete the user itself (also invalidates refresh_token_hash column) --
  await db.delete(schema.users).where(eq(schema.users.id, uidNum));

  // --- Mark any pending deletion requests for this user as completed -----
  try {
    await db
      .update(schema.accountDeletionRequests)
      .set({ status: "completed", updatedAt: new Date() })
      .where(eq(schema.accountDeletionRequests.userId, uidNum));
  } catch {
    /* table may not exist yet on very old envs — non-fatal */
  }

  // --- Non-blocking side effects: audit + confirmation email --------------
  try {
    await logAdminAction(
      event,
      { id: uidNum, email: originalEmail },
      "user.self_delete",
      uidText,
      {
        via: header(event, "user-agent")?.includes("Expo") ? "mobile_app" : "web",
        ip: getClientIp(event),
      },
    );
  } catch { /* non-fatal */ }

  // Confirmation email to the (now former) user.
  if (originalEmail) {
    void sendEmail({
      to: originalEmail,
      subject: "Your Maxton Autoz account has been deleted",
      text:
`Hi${originalName ? " " + originalName : ""},

This is confirmation that your Maxton Autoz account (${originalEmail}) has been permanently deleted, as you requested.

What we deleted:
  - Your profile, contact info and saved preferences
  - Your saved vehicles
  - Your mechanic profile (if any)
  - Your authentication credentials and refresh tokens

What we anonymised (kept for legal/tax records):
  - Past bookings and paid quote history — your name, email and phone were replaced with 'Deleted User'.

If this wasn't you, contact us immediately at ${SUPPORT_EMAIL_TO}.

Thank you for riding with us.
— The Maxton Autoz team
https://maxtonautoz.com`,
    });
  }

  // Notify support so we have a running trail of self-serve deletions.
  void sendEmail({
    to: SUPPORT_EMAIL_TO,
    subject: `[Deletion] User ${originalEmail || uidNum} self-deleted their account`,
    text:
`Automatic notification: a user just completed self-serve account deletion.

  User ID: ${uidNum}
  Email: ${originalEmail || "(none)"}
  Time: ${new Date().toISOString()}
  IP: ${getClientIp(event)}
  Path: DELETE /api/users/me

Row deletion + PII anonymisation completed. No follow-up needed.`,
  });

  return jsonResponse(200, { ok: true, deleted: true });
};

export const handler = wrapHandler(inner);

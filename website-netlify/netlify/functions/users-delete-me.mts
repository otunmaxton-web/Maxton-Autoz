/**
 * DELETE /api/users/me — permanently delete the current user's account.
 * Required by Apple App Store guideline 5.1.1(v) for account-based apps.
 *
 * Policy:
 *   1. Anonymise bookings + quote_requests (retain financial rows, strip PII).
 *   2. Hard-delete vehicles (PII-only, no historical value once user is gone).
 *   3. Hard-delete mechanic profile (if any).
 *   4. Hard-delete the user row itself last.
 *
 * The frontend must call `signOut()` immediately after a 2xx.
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
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { logAdminAction } from "./lib/admin-audit";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "DELETE") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;

  const uidNum = Number(auth.user.id);
  if (!Number.isFinite(uidNum)) return jsonResponse(400, { ok: false, error: "invalid_user" });
  const uidText = String(uidNum);

  // --- Anonymise PII on rows we keep (bookings / quotes carry financial info) --
  const anonEmail = `deleted+${uidNum}@maxton.local`;
  const anonName = "Deleted User";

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

  // Mechanic profile (if the user was a mechanic). userId is an integer here.
  await db.delete(schema.mechanics).where(eq(schema.mechanics.userId, uidNum));

  // --- Delete the user itself --------------------------------------------
  await db.delete(schema.users).where(eq(schema.users.id, uidNum));

  // Best-effort audit trail (does not block deletion on failure).
  try {
    await logAdminAction(
      event,
      { id: uidNum, email: auth.user.email || "" },
      "user.self_delete",
      uidText,
      { via: "mobile_app" },
    );
  } catch {
    /* audit-log failures are non-fatal for GDPR/Apple compliance */
  }

  return jsonResponse(200, { ok: true, deleted: true });
};

export const handler = wrapHandler(inner);

/**
 * Admin queue for account-deletion requests.
 *
 *   GET  /api/admin/deletion-requests?status=pending|approved|rejected|completed&q=...
 *        → list rows (newest first, capped at 200)
 *
 *   POST /api/admin/deletion-requests
 *        Body:
 *          { id: number, action: "approve" | "reject" | "complete", admin_note?: string }
 *
 *        - approve: sets status='approved' and (if a matching users row still
 *          exists) performs the full deletion pipeline right now, then flips
 *          to 'completed'.
 *        - reject:  sets status='rejected' + admin_note.
 *        - complete: manual override for edge cases (e.g. deletion already
 *          happened out-of-band).
 *
 * Admin only. All actions are audit-logged.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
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
import { sendEmail } from "./lib/email";

const ADMIN_ROLES = new Set(["admin", "super_admin"]);

function isAdmin(role?: string) {
  return !!role && ADMIN_ROLES.has(role);
}

async function performDeletion(uidNum: number) {
  const uidText = String(uidNum);
  const anonEmail = `deleted+${uidNum}@maxton.local`;
  const anonName = "Deleted User";
  await db.update(schema.bookings).set({ name: anonName, email: anonEmail, phone: "" }).where(eq(schema.bookings.userId, uidText));
  await db.update(schema.quoteRequests).set({ name: anonName, email: anonEmail, phone: "" }).where(eq(schema.quoteRequests.userId, uidText));
  await db.delete(schema.vehicles).where(eq(schema.vehicles.userId, uidText));
  await db.delete(schema.mechanics).where(eq(schema.mechanics.userId, uidNum));
  await db.delete(schema.users).where(eq(schema.users.id, uidNum));
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isAdmin(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  // ---- GET: list ----
  if (event.httpMethod === "GET") {
    const params = event.queryStringParameters || {};
    const status = (params.status || "").trim();
    const q = (params.q || "").trim();

    const whereClauses: any[] = [];
    if (status && ["pending", "approved", "rejected", "completed"].includes(status)) {
      whereClauses.push(eq(schema.accountDeletionRequests.status, status));
    }
    if (q) {
      const like = `%${q.toLowerCase()}%`;
      whereClauses.push(
        or(
          ilike(schema.accountDeletionRequests.email, like),
          ilike(schema.accountDeletionRequests.name, like),
          ilike(schema.accountDeletionRequests.phone, like),
        ),
      );
    }

    const rows = await db
      .select()
      .from(schema.accountDeletionRequests)
      .where(whereClauses.length ? and(...whereClauses) : undefined)
      .orderBy(desc(schema.accountDeletionRequests.createdAt))
      .limit(200);

    // Simple counts by status for the admin tab-bar.
    const counts = await db
      .select({
        status: schema.accountDeletionRequests.status,
        count: sql<number>`cast(count(*) as int)`.as("count"),
      })
      .from(schema.accountDeletionRequests)
      .groupBy(schema.accountDeletionRequests.status);

    return jsonResponse(200, { ok: true, requests: rows, counts });
  }

  // ---- POST: act on one row ----
  if (event.httpMethod !== "POST") return methodNotAllowed();

  let body: any = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { ok: false, error: "invalid_json" });
  }

  const id = Number(body.id);
  const action = String(body.action || "").trim();
  const adminNote = typeof body.admin_note === "string" ? body.admin_note.trim().slice(0, 500) : "";

  if (!Number.isFinite(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
  if (!["approve", "reject", "complete"].includes(action)) {
    return jsonResponse(400, { ok: false, error: "invalid_action" });
  }

  const existing = await db
    .select()
    .from(schema.accountDeletionRequests)
    .where(eq(schema.accountDeletionRequests.id, id))
    .limit(1);
  const row = existing[0];
  if (!row) return jsonResponse(404, { ok: false, error: "not_found" });

  const now = new Date();
  const adminId = Number(auth.user.id);

  if (action === "reject") {
    await db
      .update(schema.accountDeletionRequests)
      .set({ status: "rejected", adminNote, resolvedByUserId: adminId, updatedAt: now })
      .where(eq(schema.accountDeletionRequests.id, id));

    await logAdminAction(event, { id: adminId, email: auth.user.email }, "deletion_request.reject", String(id), { note: adminNote });

    // Optional courtesy email.
    if (row.email) {
      void sendEmail({
        to: row.email,
        subject: "Update on your Maxton Autoz account deletion request",
        text:
`Hi ${row.name || ""},

We reviewed your account deletion request (DEL-${id}) and were unable to approve it.
${adminNote ? `\nReason: ${adminNote}\n` : ""}
If you'd like to discuss, reply to this email and our team will help.

— The Maxton Autoz team`,
      });
    }

    return jsonResponse(200, { ok: true, status: "rejected" });
  }

  // approve or complete → do the deletion pipeline if a matching user still exists.
  let deleted = false;
  const targetUserId = row.userId ?? null;
  if (targetUserId) {
    const userRows = await db.select().from(schema.users).where(eq(schema.users.id, targetUserId)).limit(1);
    if (userRows[0]) {
      await performDeletion(targetUserId);
      deleted = true;
    }
  }

  await db
    .update(schema.accountDeletionRequests)
    .set({
      status: "completed",
      adminNote,
      resolvedByUserId: adminId,
      updatedAt: now,
    })
    .where(eq(schema.accountDeletionRequests.id, id));

  await logAdminAction(
    event,
    { id: adminId, email: auth.user.email },
    action === "approve" ? "deletion_request.approve" : "deletion_request.complete",
    String(id),
    { note: adminNote, actual_delete: deleted, user_id: targetUserId },
  );

  // Final confirmation to the (now-former) user.
  if (row.email) {
    void sendEmail({
      to: row.email,
      subject: "Your Maxton Autoz account has been deleted",
      text:
`Hi ${row.name || ""},

We've completed your Maxton Autoz account deletion request (DEL-${id}).
Your profile, saved vehicles, mechanic data (if any) and credentials have been permanently removed.
Past booking/quote rows have been anonymised for legal record-keeping.

If this wasn't you, contact support immediately.

— The Maxton Autoz team
https://maxtonautoz.com`,
    });
  }

  return jsonResponse(200, { ok: true, status: "completed", deleted_user: deleted });
};

export const handler = wrapHandler(inner);

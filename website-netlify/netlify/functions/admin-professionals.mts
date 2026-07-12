/**
 * Admin professional management + KYC verification center.
 *
 *   GET  /api/admin/professionals?status=pending|approved|suspended&q=...
 *        → list of pros with joined user + wallet + doc counts
 *
 *   POST /api/admin/professionals
 *        Body: { mechanic_id, action: "approve"|"reject"|"suspend"|"activate", note?: string }
 *        Also supports document review:
 *        Body: { document_id, doc_action: "approve"|"reject", note?: string }
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { logAdminAction } from "./lib/admin-audit";
import { sendEmail } from "./lib/email";

const ADMIN_ROLES = new Set(["admin", "super_admin"]);
const isAdmin = (r?: string) => !!r && ADMIN_ROLES.has(r);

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

    const clauses: any[] = [];
    if (status && ["pending", "approved", "suspended", "rejected", "banned"].includes(status)) clauses.push(eq(schema.mechanics.status, status));
    if (q) {
      const like = `%${q.toLowerCase()}%`;
      clauses.push(or(ilike(schema.users.email, like), ilike(schema.users.name, like), ilike(schema.users.phone, like)));
    }

    const rows = await db
      .select({
        mechanic_id: schema.mechanics.id,
        user_id: schema.mechanics.userId,
        name: schema.users.name,
        email: schema.users.email,
        phone: schema.users.phone,
        status: schema.mechanics.status,
        online: schema.mechanics.online,
        lat: schema.mechanics.lat,
        lng: schema.mechanics.lng,
        specialties: schema.mechanics.specialties,
        last_seen_at: schema.mechanics.lastSeenAt,
        created_at: schema.mechanics.createdAt,
        // Profile / KYC
        category: schema.professionalProfiles.category,
        city: schema.professionalProfiles.city,
        state: schema.professionalProfiles.state,
        onboarding_step: schema.professionalProfiles.onboardingStep,
        bank_name: schema.professionalProfiles.bankName,
        account_number: schema.professionalProfiles.accountNumber,
        // Wallet
        available_kobo: schema.professionalWallets.availableKobo,
        lifetime_kobo: schema.professionalWallets.lifetimeKobo,
      })
      .from(schema.mechanics)
      .leftJoin(schema.users, eq(schema.users.id, schema.mechanics.userId))
      .leftJoin(schema.professionalProfiles, eq(schema.professionalProfiles.mechanicId, schema.mechanics.id))
      .leftJoin(schema.professionalWallets, eq(schema.professionalWallets.mechanicId, schema.mechanics.id))
      .where(clauses.length ? and(...clauses) : undefined)
      .orderBy(desc(schema.mechanics.createdAt))
      .limit(200);

    // Attach doc counts for each pro.
    const withDocs = await Promise.all(rows.map(async (r) => {
      const docs = await db.select().from(schema.professionalDocuments).where(eq(schema.professionalDocuments.mechanicId, r.mechanic_id));
      return {
        ...r,
        docs,
        doc_count: docs.length,
        docs_approved: docs.filter(d => d.status === "approved").length,
        docs_pending: docs.filter(d => d.status === "pending").length,
      };
    }));

    // Counts by status for admin nav.
    const counts = await db
      .select({ status: schema.mechanics.status, count: sql<number>`cast(count(*) as int)`.as("count") })
      .from(schema.mechanics)
      .groupBy(schema.mechanics.status);

    return jsonResponse(200, { ok: true, professionals: withDocs, counts });
  }

  // ---- POST: act ----
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = event.body ? JSON.parse(event.body) : {};
  const adminId = Number(auth.user.id);
  const now = new Date();

  // Document-level review
  if (body.document_id != null) {
    const docId = Number(body.document_id);
    const docAction = String(body.doc_action || "").trim();
    if (!["approve", "reject", "resubmit"].includes(docAction)) return jsonResponse(400, { ok: false, error: "invalid_doc_action" });
    if (!Number.isFinite(docId)) return jsonResponse(400, { ok: false, error: "invalid_doc_id" });
    // "resubmit" marks the doc rejected with a resubmission note — the pro app
    // already knows how to re-upload rejected documents.
    const nextStatus = docAction === "approve" ? "approved" : "rejected";
    const noteText = docAction === "resubmit"
      ? `Resubmission requested: ${String(body.note || "Please re-upload this document.")}`.slice(0, 500)
      : String(body.note || "").slice(0, 500);
    await db
      .update(schema.professionalDocuments)
      .set({ status: nextStatus, reviewNote: noteText, reviewedByUserId: adminId, reviewedAt: now })
      .where(eq(schema.professionalDocuments.id, docId));
    await logAdminAction(event, { id: adminId, email: auth.user.email }, `pro.document.${docAction}`, String(docId), { note: body.note });
    return jsonResponse(200, { ok: true, status: nextStatus });
  }

  // Mechanic-level action
  const mechanicId = Number(body.mechanic_id);
  const action = String(body.action || "").trim();
  const note = String(body.note || "").slice(0, 500);
  if (!Number.isFinite(mechanicId)) return jsonResponse(400, { ok: false, error: "invalid_mechanic_id" });
  if (!["approve", "reject", "suspend", "activate", "ban"].includes(action)) {
    return jsonResponse(400, { ok: false, error: "invalid_action" });
  }

  const [mech] = await db
    .select({ userId: schema.mechanics.userId, status: schema.mechanics.status })
    .from(schema.mechanics)
    .where(eq(schema.mechanics.id, mechanicId))
    .limit(1);
  if (!mech) return jsonResponse(404, { ok: false, error: "not_found" });

  const statusMap: Record<string, string> = { approve: "approved", reject: "rejected", suspend: "suspended", activate: "approved", ban: "banned" };
  const nextStatus = statusMap[action];

  // On rejection or suspension, force offline.
  const patch: any = { status: nextStatus, updatedAt: now };
  if (nextStatus !== "approved") patch.online = false;
  await db.update(schema.mechanics).set(patch).where(eq(schema.mechanics.id, mechanicId));

  await logAdminAction(event, { id: adminId, email: auth.user.email }, `pro.${action}`, String(mechanicId), { note });

  // Notify the pro.
  const [u] = await db.select({ email: schema.users.email, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, mech.userId)).limit(1);
  if (u?.email) {
    const subjects: Record<string, string> = {
      approve: "You're approved on Maxton Autoz 🎉",
      reject: "Your Maxton Autoz application needs attention",
      suspend: "Your Maxton Autoz Pro account has been suspended",
      activate: "Your Maxton Autoz Pro account has been reactivated",
      ban: "Your Maxton Autoz Pro account has been banned",
    };
    void sendEmail({
      to: u.email,
      subject: subjects[action],
      text: `Hi ${u.name || ""},\n\nYour Maxton Autoz Pro account status is now: ${nextStatus.toUpperCase()}.\n${note ? `\nNote from our team:\n${note}\n` : ""}\nSign in to your app to continue.\n\n— Maxton Autoz`,
    });
  }

  return jsonResponse(200, { ok: true, status: nextStatus });
};

export const handler = wrapHandler(inner);

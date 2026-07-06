/**
 * Admin "Payouts / Withdrawals" queue (Phase 4).
 *
 *   GET  /api/admin/withdrawals?status=pending|approved|paid|rejected&q=
 *   POST /api/admin/withdrawals
 *        Body: { id, action: "approve" | "mark_paid" | "reject", note?: string }
 *
 * Flow:
 *   pending  → approve      → approved (funds already debited from pro's available balance)
 *   approved → mark_paid    → paid     (admin has completed manual bank transfer; ledger untouched)
 *   pending  → reject       → rejected (refunds amount + fee back to available_kobo)
 *
 * When Paystack keys arrive, `mark_paid` gets an automatic call to the
 * Paystack Transfer API before flipping state.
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

  if (event.httpMethod === "GET") {
    const params = event.queryStringParameters || {};
    const status = (params.status || "").trim();
    const q = (params.q || "").trim();

    const clauses: any[] = [];
    if (status && ["pending", "approved", "paid", "rejected"].includes(status)) {
      clauses.push(eq(schema.professionalWithdrawals.status, status));
    }
    if (q) {
      const like = `%${q.toLowerCase()}%`;
      clauses.push(or(
        ilike(schema.users.email, like), ilike(schema.users.name, like),
        ilike(schema.professionalWithdrawals.accountNumber, like),
      ));
    }

    const rows = await db
      .select({
        id: schema.professionalWithdrawals.id,
        mechanic_id: schema.professionalWithdrawals.mechanicId,
        amount_kobo: schema.professionalWithdrawals.amountKobo,
        fee_kobo: schema.professionalWithdrawals.feeKobo,
        method: schema.professionalWithdrawals.method,
        bank_name: schema.professionalWithdrawals.bankName,
        account_number: schema.professionalWithdrawals.accountNumber,
        account_name: schema.professionalWithdrawals.accountName,
        status: schema.professionalWithdrawals.status,
        admin_note: schema.professionalWithdrawals.adminNote,
        created_at: schema.professionalWithdrawals.createdAt,
        resolved_at: schema.professionalWithdrawals.resolvedAt,
        pro_email: schema.users.email,
        pro_name: schema.users.name,
      })
      .from(schema.professionalWithdrawals)
      .leftJoin(schema.mechanics, eq(schema.mechanics.id, schema.professionalWithdrawals.mechanicId))
      .leftJoin(schema.users, eq(schema.users.id, schema.mechanics.userId))
      .where(clauses.length ? and(...clauses) : undefined)
      .orderBy(desc(schema.professionalWithdrawals.createdAt))
      .limit(200);

    const counts = await db
      .select({ status: schema.professionalWithdrawals.status, count: sql<number>`cast(count(*) as int)`.as("count") })
      .from(schema.professionalWithdrawals)
      .groupBy(schema.professionalWithdrawals.status);

    return jsonResponse(200, { ok: true, withdrawals: rows, counts });
  }

  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = event.body ? JSON.parse(event.body) : {};
  const id = Number(body.id);
  const action = String(body.action || "").trim();
  const note = String(body.note || "").slice(0, 500);
  if (!Number.isFinite(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
  if (!["approve", "mark_paid", "reject"].includes(action)) return jsonResponse(400, { ok: false, error: "invalid_action" });

  const [row] = await db.select().from(schema.professionalWithdrawals).where(eq(schema.professionalWithdrawals.id, id)).limit(1);
  if (!row) return jsonResponse(404, { ok: false, error: "not_found" });

  const adminId = Number(auth.user.id);
  const now = new Date();
  const adminEmail = auth.user.email;

  const nextMap: Record<string, string> = { approve: "approved", mark_paid: "paid", reject: "rejected" };
  const nextStatus = nextMap[action];

  // reject → refund available_kobo
  if (action === "reject" && row.status === "pending") {
    const refund = Number(row.amountKobo) + Number(row.feeKobo);
    await db
      .update(schema.professionalWallets)
      .set({
        availableKobo: sql`${schema.professionalWallets.availableKobo} + ${refund}`,
        updatedAt: now,
      })
      .where(eq(schema.professionalWallets.mechanicId, row.mechanicId));
    await db.insert(schema.professionalTransactions).values({
      mechanicId: row.mechanicId, type: "reversal", amountKobo: refund,
      description: `Cashout DEL-${id} rejected: refund`,
    });
  }

  await db
    .update(schema.professionalWithdrawals)
    .set({ status: nextStatus, adminNote: note, resolvedByUserId: adminId, resolvedAt: now })
    .where(eq(schema.professionalWithdrawals.id, id));

  await logAdminAction(event, { id: adminId, email: adminEmail }, `withdrawal.${action}`, String(id), { note });

  // Notify the pro.
  const [m] = await db.select().from(schema.mechanics).where(eq(schema.mechanics.id, row.mechanicId)).limit(1);
  const [u] = m ? await db.select({ email: schema.users.email, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, m.userId)).limit(1) : [];
  if (u?.email) {
    const subj: Record<string, string> = {
      approve: `Cashout WD-${id} approved`,
      mark_paid: `Cashout WD-${id} paid ✅`,
      reject: `Cashout WD-${id} rejected — amount refunded`,
    };
    void sendEmail({
      to: u.email,
      subject: subj[action],
      text: `Hi ${u.name || ""},\n\nYour Maxton Autoz cashout request WD-${id} for ₦${(row.amountKobo/100).toLocaleString()} is now: ${nextStatus.toUpperCase()}.\n${note ? `\nNote: ${note}\n` : ""}${action === "reject" ? "\nYour balance has been refunded.\n" : ""}\n— Maxton Autoz`,
    });
  }

  return jsonResponse(200, { ok: true, status: nextStatus });
};

export const handler = wrapHandler(inner);

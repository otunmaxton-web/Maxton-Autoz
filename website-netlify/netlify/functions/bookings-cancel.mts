/**
 * POST /api/bookings/:id/cancel — customer-initiated cancellation.
 *
 * Body: { reason?: string }
 *
 * Policy: cancelling AFTER a professional has been assigned incurs a 30%
 * service charge (of the booking amount). Open (unassigned) requests cancel
 * free. The fee, reason, timestamp and user are stored on the booking row and
 * the decision is written to the audit log. Any active job is cancelled too.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { sql } from "drizzle-orm";
import { db, jsonResponse, methodNotAllowed, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { logAdminAction } from "./lib/admin-audit";

const CANCEL_FEE_BPS = 3000; // 30.00%

function pathId(event: HandlerEvent): string | null {
  const q = (event.queryStringParameters || {}).id;
  if (q) return q;
  const m = (event.path || "").match(/\/bookings\/([^/]+)\/cancel/);
  return m ? m[1] : null;
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;

  const idStr = pathId(event);
  if (!idStr) return jsonResponse(400, { ok: false, error: "missing_booking_id" });
  const body = parseBody<{ reason?: unknown }>(event) || {};
  const reason = String(body.reason || "").slice(0, 400);

  const numericId = Number(idStr);
  const byNumeric = Number.isFinite(numericId) && String(numericId) === idStr;

  let result: { err?: number; code?: string; feeKobo?: number; bookingId?: number } = {};

  await db.transaction(async (tx: any) => {
    const locked = await tx.execute(byNumeric
      ? sql`SELECT id, user_id, email, status, provider_id, price_kobo FROM bookings WHERE id = ${numericId} FOR UPDATE`
      : sql`SELECT id, user_id, email, status, provider_id, price_kobo FROM bookings WHERE booking_id = ${idStr} FOR UPDATE`);
    const b = ((locked.rows || locked) as any[])[0];
    if (!b) { result = { err: 404, code: "not_found" }; return; }

    // Only the booking owner can cancel.
    const ownerOk = (b.user_id && String(b.user_id) === String(auth.user.id)) ||
      ((b.email || "").toLowerCase() === (auth.user.email || "").toLowerCase());
    if (!ownerOk) { result = { err: 403, code: "forbidden" }; return; }

    if (["completed", "cancelled"].includes(b.status)) {
      result = { err: 409, code: `already_${b.status}` };
      return;
    }

    // 30% fee applies once a professional has been assigned.
    const price = Number(b.price_kobo || 0);
    const feeKobo = b.provider_id && price > 0 ? Math.ceil((price * CANCEL_FEE_BPS) / 10000) : 0;

    await tx.execute(sql`
      UPDATE bookings
         SET status = 'cancelled',
             cancelled_at = now(),
             cancellation_reason = ${reason},
             cancellation_fee_kobo = ${feeKobo},
             updated_at = now()
       WHERE id = ${b.id}
    `);
    // Cancel any in-flight job so the pro's feed updates immediately.
    await tx.execute(sql`
      UPDATE jobs
         SET status = 'cancelled', cancelled_at = now(),
             cancel_reason = ${("Customer cancelled" + (reason ? `: ${reason}` : "")).slice(0, 200)}
       WHERE booking_id = ${b.id}
         AND status IN ('offered', 'accepted', 'en_route', 'arrived', 'started')
    `);
    result = { feeKobo, bookingId: Number(b.id) };
  });

  if (result.err) return jsonResponse(result.err, { ok: false, error: result.code });

  await logAdminAction(event, { id: Number(auth.user.id), email: auth.user.email }, "booking.customer_cancel", String(result.bookingId), {
    fee_kobo: result.feeKobo, reason,
  }).catch(() => {});

  return jsonResponse(200, { ok: true, cancelled: true, fee_kobo: result.feeKobo || 0 });
};

export const handler = wrapHandler(inner);

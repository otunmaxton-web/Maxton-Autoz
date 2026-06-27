/**
 * POST /api/admin/bookings/escalate
 *
 * Body: { booking_id: number, reason?: string }
 *
 * Auth: dispatcher / admin / super_admin.
 *
 * Sets booking.status = 'escalated' (or 'emergency' if reason matches /emergency|sos/i).
 * Useful when a customer reports a stuck mechanic, no-show, or true emergency.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  parseBody,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isDispatcher } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isDispatcher(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  const body = parseBody<{ booking_id?: unknown; reason?: unknown }>(event) || {};
  const bookingId = Number(body.booking_id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) return jsonResponse(400, { ok: false, error: "invalid_booking_id" });

  const rows = await db.select().from(schema.bookings).where(eq(schema.bookings.id, bookingId)).limit(1);
  if (!rows.length) return jsonResponse(404, { ok: false, error: "booking_not_found" });
  const booking = rows[0];
  if (["completed", "cancelled"].includes(booking.status)) {
    return jsonResponse(409, { ok: false, error: "booking_already_closed", status: booking.status });
  }

  const reason = typeof body.reason === "string" ? body.reason.slice(0, 240) : "";
  const nextStatus = /emergency|sos/i.test(reason) ? "emergency" : "escalated";

  if (booking.status === nextStatus) {
    return jsonResponse(200, { ok: true, no_change: true, booking_id: String(bookingId), status: nextStatus });
  }

  const updated = await db.update(schema.bookings)
    .set({
      status: nextStatus,
      notes: booking.notes
        ? `${booking.notes}\n[escalated] ${reason || "flagged by dispatcher"}`
        : `[escalated] ${reason || "flagged by dispatcher"}`,
      updatedAt: new Date(),
    })
    .where(eq(schema.bookings.id, bookingId))
    .returning();

  log.info("booking-escalated", { event, dispatcher: String(auth.user.id), booking_id: String(bookingId), from: booking.status, to: nextStatus, reason });
  return jsonResponse(200, {
    ok: true,
    booking_id: String(bookingId),
    status: updated[0].status,
    previous_status: booking.status,
    reason,
  });
};

export const handler = wrapHandler(inner);

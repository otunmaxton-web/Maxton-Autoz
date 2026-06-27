/**
 * POST /api/admin/jobs/dispatch
 *
 * Body: { booking_id: number, mechanic_id: number }
 *
 * Auth: dispatcher / admin / super_admin (uses isDispatcher).
 *
 * Creates a job row in 'offered' state. The mechanic then accepts/declines
 * via /api/jobs/action. Multiple jobs can be offered for the same booking
 * to different mechanics; the booking row's provider_id is set when the
 * mechanic ACCEPTS (handled by the mobile mechanic screen / a future
 * job-accept hook).
 *
 * Validation:
 *   - booking exists and is not already completed/cancelled
 *   - mechanic exists, status='approved'
 *   - no existing 'offered' or 'accepted' job for the same booking+mechanic pair
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, eq, inArray } from "drizzle-orm";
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

  const body = parseBody<{ booking_id?: unknown; mechanic_id?: unknown }>(event) || {};
  const bookingId = Number(body.booking_id);
  const mechanicId = Number(body.mechanic_id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) return jsonResponse(400, { ok: false, error: "invalid_booking_id" });
  if (!Number.isInteger(mechanicId) || mechanicId <= 0) return jsonResponse(400, { ok: false, error: "invalid_mechanic_id" });

  const [bookingRows, mechRows] = await Promise.all([
    db.select().from(schema.bookings).where(eq(schema.bookings.id, bookingId)).limit(1),
    db.select().from(schema.mechanics).where(eq(schema.mechanics.id, mechanicId)).limit(1),
  ]);
  if (!bookingRows.length) return jsonResponse(404, { ok: false, error: "booking_not_found" });
  if (!mechRows.length) return jsonResponse(404, { ok: false, error: "mechanic_not_found" });

  const booking = bookingRows[0];
  const mechanic = mechRows[0];
  if (mechanic.status !== "approved") return jsonResponse(409, { ok: false, error: "mechanic_not_approved" });
  if (["completed", "cancelled"].includes(booking.status)) {
    return jsonResponse(409, { ok: false, error: "booking_already_closed", status: booking.status });
  }

  // Refuse if there's already an active job between this booking+mechanic.
  const existing = await db.select({ id: schema.jobs.id, status: schema.jobs.status }).from(schema.jobs)
    .where(and(eq(schema.jobs.bookingId, bookingId), eq(schema.jobs.mechanicId, mechanicId), inArray(schema.jobs.status, ["offered", "accepted", "en_route", "started"])))
    .limit(1);
  if (existing.length) {
    return jsonResponse(409, { ok: false, error: "already_dispatched", existing_job_id: String(existing[0].id), status: existing[0].status });
  }

  const inserted = await db.insert(schema.jobs).values({
    bookingId,
    mechanicId,
    status: "offered",
  }).returning();
  const job = inserted[0];

  // Mark the booking as 'assigned' so the customer sees a status change.
  if (booking.status === "pending") {
    await db.update(schema.bookings)
      .set({ status: "assigned", providerId: mechanicId, providerName: `mechanic-${mechanicId}`, updatedAt: new Date() })
      .where(eq(schema.bookings.id, bookingId));
  }

  log.info("job-dispatched", { event, dispatcher: String(auth.user.id), job_id: String(job.id), booking_id: String(bookingId), mechanic_id: String(mechanicId) });
  return jsonResponse(201, {
    ok: true,
    job: {
      id: String(job.id),
      booking_id: String(job.bookingId),
      mechanic_id: String(job.mechanicId),
      status: job.status,
      offered_at: job.offeredAt ? new Date(job.offeredAt).toISOString() : null,
    },
  });
};

export const handler = wrapHandler(inner);

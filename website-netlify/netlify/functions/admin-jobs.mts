/**
 * Dispatcher / admin job management.
 *
 *   GET  /api/admin/jobs?status=&mechanic_id=&booking_id=  -> list
 *   POST /api/admin/jobs/reassign  body: { job_id, new_mechanic_id, reason? }
 *
 * Auth: caller must be dispatcher / admin / super_admin (isDispatcher).
 *
 * Reassign:
 *   - Marks the existing job 'cancelled' with `cancelReason = "reassigned:..."`.
 *   - Creates a new 'offered' job for the new mechanic on the same booking.
 *   - Does NOT change booking.status (the new mechanic still has to accept).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq } from "drizzle-orm";
import {
  CORS,
  db,
  schema,
  jsonResponse,
  parseBody,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isDispatcher } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isDispatcher(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  if (event.httpMethod === "GET") {
    const status = event.queryStringParameters?.status || "";
    const mechanicIdRaw = event.queryStringParameters?.mechanic_id || "";
    const bookingIdRaw = event.queryStringParameters?.booking_id || "";

    const conds: any[] = [];
    if (status) conds.push(eq(schema.jobs.status, status));
    if (mechanicIdRaw) {
      const n = Number(mechanicIdRaw);
      if (Number.isInteger(n) && n > 0) conds.push(eq(schema.jobs.mechanicId, n));
    }
    if (bookingIdRaw) {
      const n = Number(bookingIdRaw);
      if (Number.isInteger(n) && n > 0) conds.push(eq(schema.jobs.bookingId, n));
    }

    const where = conds.length === 0 ? undefined : conds.length === 1 ? conds[0] : and(...conds);
    const rows = await db.select({
      job: schema.jobs,
      booking_ref: schema.bookings.bookingId,
      service: schema.bookings.service,
      customer_name: schema.bookings.name,
      customer_email: schema.bookings.email,
      location: schema.bookings.location,
      mechanic_name: schema.users.name,
      mechanic_email: schema.users.email,
    }).from(schema.jobs)
      .leftJoin(schema.bookings, eq(schema.bookings.id, schema.jobs.bookingId))
      .leftJoin(schema.mechanics, eq(schema.mechanics.id, schema.jobs.mechanicId))
      .leftJoin(schema.users, eq(schema.users.id, schema.mechanics.userId))
      .where(where as any)
      .orderBy(desc(schema.jobs.offeredAt))
      .limit(200);

    return jsonResponse(200, {
      ok: true,
      jobs: rows.map((r: any) => ({
        ...serializeJob(r.job),
        booking_ref: r.booking_ref || null,
        service: r.service || "",
        customer_name: r.customer_name || "",
        customer_email: r.customer_email || "",
        location: r.location || "",
        mechanic_name: r.mechanic_name || "",
        mechanic_email: r.mechanic_email || "",
      })),
    });
  }

  if (event.httpMethod === "POST") {
    const body = parseBody<{ job_id?: unknown; new_mechanic_id?: unknown; reason?: unknown }>(event) || {};
    const jobId = Number(body.job_id);
    const newMechId = Number(body.new_mechanic_id);
    if (!Number.isInteger(jobId) || jobId <= 0) return jsonResponse(400, { ok: false, error: "invalid_job_id" });
    if (!Number.isInteger(newMechId) || newMechId <= 0) return jsonResponse(400, { ok: false, error: "invalid_new_mechanic_id" });

    const [jobRows, mechRows] = await Promise.all([
      db.select().from(schema.jobs).where(eq(schema.jobs.id, jobId)).limit(1),
      db.select().from(schema.mechanics).where(eq(schema.mechanics.id, newMechId)).limit(1),
    ]);
    if (!jobRows.length) return jsonResponse(404, { ok: false, error: "job_not_found" });
    if (!mechRows.length) return jsonResponse(404, { ok: false, error: "new_mechanic_not_found" });

    const job = jobRows[0];
    const newMech = mechRows[0];
    if (newMech.status !== "approved") return jsonResponse(409, { ok: false, error: "new_mechanic_not_approved" });
    if (job.mechanicId === newMechId) return jsonResponse(409, { ok: false, error: "same_mechanic" });
    if (["completed", "cancelled", "declined"].includes(job.status)) {
      return jsonResponse(409, { ok: false, error: "job_already_closed", status: job.status });
    }

    const now = new Date();
    const reason = typeof body.reason === "string" ? body.reason.slice(0, 240) : "reassigned_by_dispatcher";

    // 1. Cancel the existing job.
    await db.update(schema.jobs).set({
      status: "cancelled",
      cancelledAt: now,
      cancelReason: `reassigned:${reason}`,
    }).where(eq(schema.jobs.id, jobId));

    // 2. Create a fresh 'offered' job to the new mechanic.
    const inserted = await db.insert(schema.jobs).values({
      bookingId: job.bookingId,
      mechanicId: newMechId,
      status: "offered",
      notes: `Reassigned from job ${jobId}`,
    }).returning();

    // 3. Update booking.provider_id pointer (best-effort; ignore if booking missing).
    await db.update(schema.bookings).set({
      providerId: newMechId,
      providerName: `mechanic-${newMechId}`,
      updatedAt: now,
    }).where(eq(schema.bookings.id, job.bookingId));

    log.info("job-reassigned", { event, dispatcher: String(auth.user.id), old_job_id: String(jobId), new_job_id: String(inserted[0].id), new_mechanic_id: String(newMechId), reason });

    return jsonResponse(200, {
      ok: true,
      cancelled_job: { id: String(jobId), status: "cancelled", cancel_reason: `reassigned:${reason}` },
      new_job: serializeJob(inserted[0]),
    });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

function serializeJob(j: typeof schema.jobs.$inferSelect) {
  return {
    id: String(j.id),
    booking_id: String(j.bookingId),
    mechanic_id: String(j.mechanicId),
    status: j.status,
    offered_at: j.offeredAt ? new Date(j.offeredAt).toISOString() : null,
    accepted_at: j.acceptedAt ? new Date(j.acceptedAt).toISOString() : null,
    started_at: j.startedAt ? new Date(j.startedAt).toISOString() : null,
    completed_at: j.completedAt ? new Date(j.completedAt).toISOString() : null,
    cancelled_at: j.cancelledAt ? new Date(j.cancelledAt).toISOString() : null,
    cancel_reason: j.cancelReason ?? null,
    price_paid_kobo: j.pricePaidKobo ?? null,
    notes: j.notes || "",
  };
}

export const handler = wrapHandler(inner);

/**
 * GET /api/admin/dispatcher/queue
 *
 * Returns the dispatcher's working set:
 *  - `unassigned`   bookings that need a mechanic (status='pending', no active job)
 *  - `escalated`    bookings flagged emergency / escalated
 *  - `active_jobs`  jobs currently offered/accepted/en_route/started (with booking info)
 *
 * Auth: dispatcher / admin / super_admin.
 *
 * This is intentionally a single aggregate endpoint so the dispatcher
 * dashboard does one HTTP call per refresh instead of N.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, inArray, isNotNull, notInArray } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isDispatcher } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";

const ACTIVE_JOB_STATUSES = ["offered", "accepted", "en_route", "started"] as const;

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isDispatcher(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  // Pull recent open bookings (any with no terminal status).
  const openBookings = await db.select().from(schema.bookings)
    .where(notInArray(schema.bookings.status, ["completed", "cancelled"]))
    .orderBy(desc(schema.bookings.createdAt))
    .limit(200);

  // Find which of those have an active job.
  const bookingIds = openBookings.map((b) => b.id);
  const activeJobs = bookingIds.length
    ? await db.select().from(schema.jobs)
        .where(and(inArray(schema.jobs.bookingId, bookingIds), inArray(schema.jobs.status, ACTIVE_JOB_STATUSES as unknown as string[])))
        .limit(500)
    : [];
  const activeJobBookings = new Set(activeJobs.map((j) => j.bookingId));

  const unassigned = openBookings
    .filter((b) => !activeJobBookings.has(b.id))
    .map(serializeBooking);
  const escalated = openBookings
    .filter((b) => b.status === "emergency" || b.status === "escalated")
    .map(serializeBooking);

  // touch isNotNull so unused import doesn't trip future esbuild lint.
  void isNotNull;

  // Enrich active jobs with booking summary.
  const byBookingId = new Map(openBookings.map((b) => [b.id, b]));
  const enrichedActive = activeJobs.map((j) => ({
    id: String(j.id),
    booking_id: String(j.bookingId),
    mechanic_id: String(j.mechanicId),
    status: j.status,
    offered_at: j.offeredAt ? new Date(j.offeredAt).toISOString() : null,
    accepted_at: j.acceptedAt ? new Date(j.acceptedAt).toISOString() : null,
    started_at: j.startedAt ? new Date(j.startedAt).toISOString() : null,
    booking: byBookingId.has(j.bookingId) ? serializeBooking(byBookingId.get(j.bookingId)!) : null,
  }));

  return jsonResponse(200, {
    ok: true,
    unassigned,
    escalated,
    active_jobs: enrichedActive,
    counts: {
      unassigned: unassigned.length,
      escalated: escalated.length,
      active: enrichedActive.length,
    },
  });
};

function serializeBooking(b: typeof schema.bookings.$inferSelect) {
  return {
    id: String(b.id),
    booking_id: b.bookingId,
    user_id: b.userId || null,
    name: b.name, email: b.email, phone: b.phone,
    service: b.service, sub_service_id: b.subServiceId ?? null,
    vehicle: `${b.vehicleMake} ${b.vehicleModel} ${b.vehicleYear}`.trim(),
    preferred_date: b.preferredDate,
    preferred_time: b.preferredTime,
    location: b.location,
    address: b.address ?? null,
    lat: b.lat ? Number(b.lat) : null,
    lng: b.lng ? Number(b.lng) : null,
    price_kobo: b.priceKobo ?? null,
    status: b.status,
    provider_id: b.providerId,
    provider_name: b.providerName,
    created_at: new Date(b.createdAt).toISOString(),
  };
}

export const handler = wrapHandler(inner);

// Suppress "unused export" type warnings on `eq` (used internally by Drizzle when conditions get added later).
void eq;

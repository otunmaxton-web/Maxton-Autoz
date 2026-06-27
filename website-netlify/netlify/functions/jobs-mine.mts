/**
 * GET /api/jobs/mine -- list jobs offered to / accepted by the current mechanic.
 *
 * Auth: requires role='mechanic' and an approved mechanics row. Filter by
 * ?status=offered|accepted|en_route|started|completed|cancelled|active to
 * narrow; "active" returns everything except completed/cancelled.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isMechanic } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isMechanic(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  const mechRows = await db.select().from(schema.mechanics).where(eq(schema.mechanics.userId, Number(auth.user.id))).limit(1);
  if (!mechRows.length) return jsonResponse(404, { ok: false, error: "not_a_mechanic" });
  const mechanic = mechRows[0];

  const statusFilter = (event.queryStringParameters?.status || "").toLowerCase();
  const ACTIVE = ["offered", "accepted", "en_route", "started"];
  const ALL = [...ACTIVE, "completed", "declined", "cancelled"];

  let rows;
  if (statusFilter === "active") {
    rows = await db.select().from(schema.jobs)
      .where(and(eq(schema.jobs.mechanicId, mechanic.id), inArray(schema.jobs.status, ACTIVE)))
      .orderBy(desc(schema.jobs.offeredAt)).limit(100);
  } else if (ALL.includes(statusFilter)) {
    rows = await db.select().from(schema.jobs)
      .where(and(eq(schema.jobs.mechanicId, mechanic.id), eq(schema.jobs.status, statusFilter)))
      .orderBy(desc(schema.jobs.offeredAt)).limit(100);
  } else {
    rows = await db.select().from(schema.jobs)
      .where(eq(schema.jobs.mechanicId, mechanic.id))
      .orderBy(desc(schema.jobs.offeredAt)).limit(100);
  }

  // Touch a no-op so unused imports don't trip esbuild later if the impl changes.
  void ne; void sql;

  // Enrich with the booking row (best-effort -- some bookings may have been
  // hard-deleted; mechanic still sees the job-level info).
  const bookingIds = Array.from(new Set(rows.map((j) => j.bookingId)));
  const bookings = bookingIds.length
    ? await db.select().from(schema.bookings).where(inArray(schema.bookings.id, bookingIds)).limit(bookingIds.length)
    : [];
  const byId = new Map(bookings.map((b) => [b.id, b]));

  const jobs = rows.map((j) => ({
    id: String(j.id),
    booking_id: String(j.bookingId),
    status: j.status,
    offered_at: j.offeredAt ? new Date(j.offeredAt).toISOString() : null,
    accepted_at: j.acceptedAt ? new Date(j.acceptedAt).toISOString() : null,
    started_at: j.startedAt ? new Date(j.startedAt).toISOString() : null,
    completed_at: j.completedAt ? new Date(j.completedAt).toISOString() : null,
    cancel_reason: j.cancelReason ?? null,
    price_paid_kobo: j.pricePaidKobo ?? null,
    notes: j.notes || "",
    booking: byId.has(j.bookingId) ? {
      booking_id: byId.get(j.bookingId)!.bookingId,
      service: byId.get(j.bookingId)!.service,
      customer_name: byId.get(j.bookingId)!.name,
      customer_phone: byId.get(j.bookingId)!.phone,
      location: byId.get(j.bookingId)!.location,
      address: byId.get(j.bookingId)!.address ?? null,
      lat: byId.get(j.bookingId)!.lat ? Number(byId.get(j.bookingId)!.lat) : null,
      lng: byId.get(j.bookingId)!.lng ? Number(byId.get(j.bookingId)!.lng) : null,
      price_kobo: byId.get(j.bookingId)!.priceKobo ?? null,
    } : null,
  }));

  return jsonResponse(200, { ok: true, jobs });
};

export const handler = wrapHandler(inner);

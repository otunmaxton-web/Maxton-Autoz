/**
 * Admin: bookings management.
 *   GET    /api/admin/bookings              -> list (status / q filter)
 *   PATCH  /api/admin/bookings?id=xxx       -> { status, notes? }
 *   DELETE /api/admin/bookings?id=xxx       -> hard delete
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { CORS, db, schema, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const BOOKING_STATUSES = new Set(["pending", "confirmed", "in_progress", "completed", "cancelled"]);

type BookingRow = typeof schema.bookings.$inferSelect;

function toPublic(b: BookingRow, assignments?: Map<number, { mechanic_id: number; mechanic_name: string; job_status: string }>) {
  const assigned = assignments?.get(b.id) ?? null;
  return {
    id: b.bookingId || String(b.id),
    _id: String(b.id),
    name: b.name, email: b.email, phone: b.phone,
    service: b.service,
    vehicle: `${b.vehicleMake || ""} ${b.vehicleModel || ""} ${b.vehicleYear || ""}`.trim(),
    preferred_date: b.preferredDate, preferred_time: b.preferredTime,
    location: b.location, notes: b.notes,
    status: b.status || "pending",
    user_id: b.userId || null,
    created_at: new Date(b.createdAt).toISOString(),
    // Session B follow-up: expose the assigned mechanic (from the jobs table)
    // so the admin bookings list can render the "which pro received this?"
    // column live. Null means the request hasn't been dispatched yet.
    assigned_mechanic_id: assigned?.mechanic_id ?? null,
    assigned_mechanic_name: assigned?.mechanic_name ?? null,
    job_status: assigned?.job_status ?? null,
    // Payment + cancellation trail (customer 30% fee policy).
    price_kobo: b.priceKobo != null ? Number(b.priceKobo) : null,
    payment_method: b.paymentMethod || "",
    cancelled_at: b.cancelledAt ? new Date(b.cancelledAt).toISOString() : null,
    cancellation_reason: b.cancellationReason || "",
    cancellation_fee_kobo: b.cancellationFeeKobo != null ? Number(b.cancellationFeeKobo) : null,
  };
}

function idParam(event: HandlerEvent): number | null {
  const n = Number(event.queryStringParameters?.id || "");
  return Number.isInteger(n) && n > 0 ? n : null;
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  if (event.httpMethod === "GET") {
    const status = (event.queryStringParameters?.status || "").trim();
    const q = (event.queryStringParameters?.q || "").trim();
    const conds: SQL[] = [];
    if (status && BOOKING_STATUSES.has(status)) conds.push(eq(schema.bookings.status, status));
    if (q) {
      const like = `%${q}%`;
      conds.push(or(
        ilike(schema.bookings.name, like),
        ilike(schema.bookings.email, like),
        ilike(schema.bookings.phone, like),
        ilike(schema.bookings.bookingId, like),
      )!);
    }
    const rows = await db.select().from(schema.bookings)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(schema.bookings.createdAt))
      .limit(200);

    // Fetch the latest live job per booking (offered / accepted / en_route /
    // started / assigned) so the admin sees the current dispatcher assignment.
    // A single JOIN would be cleaner but the jobs table can have multiple
    // offers per booking during reassignment, so we pick the most recent one.
    const bookingIds = rows.map((r) => r.id);
    const assignments = new Map<number, { mechanic_id: number; mechanic_name: string; job_status: string }>();
    if (bookingIds.length) {
      const jobRows = await db.execute(sql`
        SELECT DISTINCT ON (j.booking_id)
          j.booking_id, j.mechanic_id, j.status AS job_status, u.name AS mechanic_name
        FROM jobs j
        LEFT JOIN mechanics m ON m.id = j.mechanic_id
        LEFT JOIN users u ON u.id = m.user_id
        WHERE j.booking_id = ANY(${bookingIds}::int[])
        ORDER BY j.booking_id, j.offered_at DESC
      `);
      const raw = (jobRows.rows || jobRows) as any[];
      for (const r of raw) {
        assignments.set(Number(r.booking_id), {
          mechanic_id: Number(r.mechanic_id),
          mechanic_name: r.mechanic_name || `mechanic-${r.mechanic_id}`,
          job_status: String(r.job_status || "offered"),
        });
      }
    }

    return jsonResponse(200, { ok: true, bookings: rows.map((r) => toPublic(r, assignments)) });
  }

  if (event.httpMethod === "PATCH" || event.httpMethod === "PUT") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<{ status?: string; notes?: string }>(event) || {};
    const update: Partial<BookingRow> = { updatedAt: new Date() };
    if (typeof body.status === "string") {
      if (!BOOKING_STATUSES.has(body.status)) return jsonResponse(400, { ok: false, error: "invalid_status" });
      update.status = body.status;
    }
    if (typeof body.notes === "string") update.notes = body.notes.slice(0, 4000);
    const rows = await db.update(schema.bookings).set(update).where(eq(schema.bookings.id, id)).returning();
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, booking: toPublic(rows[0]) });
  }

  if (event.httpMethod === "DELETE") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const rows = await db.delete(schema.bookings).where(eq(schema.bookings.id, id)).returning({ id: schema.bookings.id });
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, deleted: String(id) });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

export const handler = wrapHandler(inner);

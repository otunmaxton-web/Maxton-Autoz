/**
 * Admin: bookings management.
 *   GET    /api/admin/bookings              -> list (status / q filter)
 *   PATCH  /api/admin/bookings?id=xxx       -> { status, notes? }
 *   DELETE /api/admin/bookings?id=xxx       -> hard delete
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { CORS, db, schema, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const BOOKING_STATUSES = new Set(["pending", "confirmed", "in_progress", "completed", "cancelled"]);

type BookingRow = typeof schema.bookings.$inferSelect;

function toPublic(b: BookingRow) {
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
    return jsonResponse(200, { ok: true, bookings: rows.map(toPublic) });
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

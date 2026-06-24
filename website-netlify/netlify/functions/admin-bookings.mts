/**
 * Admin: bookings management.
 *   GET    /api/admin/bookings              -> list (status / q filter)
 *   PATCH  /api/admin/bookings?id=xxx       -> { status, notes? }
 *   DELETE /api/admin/bookings?id=xxx       -> hard delete
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { ObjectId } from "mongodb";
import { CORS, getDb, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";

const BOOKING_STATUSES = new Set(["pending", "confirmed", "in_progress", "completed", "cancelled"]);

function toPublic(b: any) {
  return {
    id: b.booking_id || String(b._id),
    _id: String(b._id),
    name: b.name, email: b.email, phone: b.phone,
    service: b.service,
    vehicle: `${b.vehicle_make || ""} ${b.vehicle_model || ""} ${b.vehicle_year || ""}`.trim(),
    preferred_date: b.preferred_date, preferred_time: b.preferred_time,
    location: b.location, notes: b.notes,
    status: b.status || "pending",
    user_id: b.user_id || null,
    created_at: b.created_at,
  };
}

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const db = await getDb();
  const col = db.collection("bookings");

  if (event.httpMethod === "GET") {
    const status = (event.queryStringParameters?.status || "").trim();
    const q = (event.queryStringParameters?.q || "").trim();
    const filter: any = {};
    if (status && BOOKING_STATUSES.has(status)) filter.status = status;
    if (q) filter.$or = [
      { name: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
      { phone: { $regex: q, $options: "i" } },
      { booking_id: { $regex: q, $options: "i" } },
    ];
    const docs = await col.find(filter).sort({ created_at: -1 }).limit(200).toArray();
    return jsonResponse(200, { ok: true, bookings: docs.map(toPublic) });
  }

  if (event.httpMethod === "PATCH" || event.httpMethod === "PUT") {
    const id = event.queryStringParameters?.id || "";
    if (!ObjectId.isValid(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<{ status?: string; notes?: string }>(event) || {};
    const update: any = { updated_at: new Date() };
    if (typeof body.status === "string") {
      if (!BOOKING_STATUSES.has(body.status)) return jsonResponse(400, { ok: false, error: "invalid_status" });
      update.status = body.status;
    }
    if (typeof body.notes === "string") update.notes = body.notes.slice(0, 4000);
    const r = await col.findOneAndUpdate({ _id: new ObjectId(id) }, { $set: update }, { returnDocument: "after" });
    if (!r) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, booking: toPublic(r) });
  }

  if (event.httpMethod === "DELETE") {
    const id = event.queryStringParameters?.id || "";
    if (!ObjectId.isValid(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const r = await col.deleteOne({ _id: new ObjectId(id) });
    if (!r.deletedCount) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, deleted: id });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

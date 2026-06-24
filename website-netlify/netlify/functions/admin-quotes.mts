/**
 * Admin: quote_requests management.
 *   GET    /api/admin/quotes            -> list (status / q filter; can include photos with ?with_photos=1)
 *   PATCH  /api/admin/quotes?id=xxx     -> { status, notes? }
 *   DELETE /api/admin/quotes?id=xxx     -> hard delete
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { ObjectId } from "mongodb";
import { CORS, getDb, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";

const QUOTE_STATUSES = new Set(["new", "reviewing", "sent", "approved", "declined"]);

function toPublic(q: any, includePhotos: boolean) {
  return {
    id: q.quote_id || String(q._id),
    _id: String(q._id),
    name: q.name, email: q.email, phone: q.phone,
    service: q.service, vehicle: q.vehicle, description: q.description,
    photo_count: typeof q.photo_count === "number" ? q.photo_count : (Array.isArray(q.photos) ? q.photos.length : 0),
    photos: includePhotos && Array.isArray(q.photos) ? q.photos : undefined,
    status: q.status || "new",
    user_id: q.user_id || null,
    created_at: q.created_at,
  };
}

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const db = await getDb();
  const col = db.collection("quote_requests");

  if (event.httpMethod === "GET") {
    const status = (event.queryStringParameters?.status || "").trim();
    const q = (event.queryStringParameters?.q || "").trim();
    const includePhotos = (event.queryStringParameters?.with_photos || "") === "1";
    const filter: any = {};
    if (status && QUOTE_STATUSES.has(status)) filter.status = status;
    if (q) filter.$or = [
      { name: { $regex: q, $options: "i" } },
      { email: { $regex: q, $options: "i" } },
      { phone: { $regex: q, $options: "i" } },
      { quote_id: { $regex: q, $options: "i" } },
    ];
    // Limit photos in list view (1 photo only by default) to stay lean.
    const projection = includePhotos ? {} : { photos: 0 };
    const docs = await col.find(filter).sort({ created_at: -1 }).limit(200).project(projection).toArray();
    return jsonResponse(200, { ok: true, quotes: docs.map((d: any) => toPublic(d, includePhotos)) });
  }

  if (event.httpMethod === "PATCH" || event.httpMethod === "PUT") {
    const id = event.queryStringParameters?.id || "";
    if (!ObjectId.isValid(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<{ status?: string; notes?: string }>(event) || {};
    const update: any = { updated_at: new Date() };
    if (typeof body.status === "string") {
      if (!QUOTE_STATUSES.has(body.status)) return jsonResponse(400, { ok: false, error: "invalid_status" });
      update.status = body.status;
    }
    if (typeof body.notes === "string") update.admin_notes = body.notes.slice(0, 4000);
    const r = await col.findOneAndUpdate({ _id: new ObjectId(id) }, { $set: update }, { returnDocument: "after" });
    if (!r) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, quote: toPublic(r, false) });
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

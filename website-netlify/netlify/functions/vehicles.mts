/**
 * Vehicles CRUD (auth-gated). Single function handling:
 *   GET    /api/vehicles            -> list current user's vehicles
 *   POST   /api/vehicles            -> create vehicle
 *   PUT    /api/vehicles?id=<id>    -> update vehicle
 *   DELETE /api/vehicles?id=<id>    -> delete vehicle
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { ObjectId } from "mongodb";
import { CORS, getDb, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";

type VehicleDoc = {
  _id?: ObjectId;
  user_id: string;
  make: string;
  model: string;
  year: string;
  plate: string;
  color: string;
  notes: string;
  created_at: Date;
  updated_at: Date;
};

function publicVehicle(v: VehicleDoc & { _id: ObjectId }) {
  return {
    id: v._id.toString(),
    make: v.make, model: v.model, year: v.year,
    plate: v.plate, color: v.color, notes: v.notes,
    created_at: v.created_at.toISOString(),
    updated_at: v.updated_at.toISOString(),
  };
}

function clean(p: any, field: string, max: number, required = false): string | null {
  const v = String(p?.[field] ?? "").trim();
  if (required && !v) return null;
  if (v.length > max) return null;
  return v;
}

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = auth.user._id.toString();
  const db = await getDb();
  const col = db.collection<VehicleDoc>("vehicles");

  // Ensure index for fast listing by owner (idempotent).
  await col.createIndex({ user_id: 1, created_at: -1 }).catch(() => {});

  if (event.httpMethod === "GET") {
    const docs = await col.find({ user_id: userId }).sort({ created_at: -1 }).limit(100).toArray();
    return jsonResponse(200, { ok: true, vehicles: docs.map((d) => publicVehicle(d as VehicleDoc & { _id: ObjectId })) });
  }

  if (event.httpMethod === "POST") {
    const body = parseBody<Record<string, unknown>>(event) || {};
    const make = clean(body, "make", 60, true);
    const model = clean(body, "model", 60, true);
    const year = clean(body, "year", 4) || "";
    const plate = clean(body, "plate", 20) || "";
    const color = clean(body, "color", 30) || "";
    const notes = clean(body, "notes", 1000) || "";
    if (!make || !model) return jsonResponse(400, { ok: false, error: "make_and_model_required" });
    if (year && !/^\d{4}$/.test(year)) return jsonResponse(400, { ok: false, error: "invalid_year" });

    const now = new Date();
    const doc: VehicleDoc = { user_id: userId, make, model, year, plate, color, notes, created_at: now, updated_at: now };
    const r = await col.insertOne(doc);
    return jsonResponse(201, { ok: true, vehicle: publicVehicle({ ...doc, _id: r.insertedId }) });
  }

  if (event.httpMethod === "PUT" || event.httpMethod === "PATCH") {
    const id = event.queryStringParameters?.id || "";
    if (!ObjectId.isValid(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<Record<string, unknown>>(event) || {};
    const update: Partial<VehicleDoc> = { updated_at: new Date() };
    const make = clean(body, "make", 60);
    const model = clean(body, "model", 60);
    const year = clean(body, "year", 4);
    const plate = clean(body, "plate", 20);
    const color = clean(body, "color", 30);
    const notes = clean(body, "notes", 1000);
    if (make !== null && make !== "") update.make = make;
    if (model !== null && model !== "") update.model = model;
    if (year !== null) {
      if (year && !/^\d{4}$/.test(year)) return jsonResponse(400, { ok: false, error: "invalid_year" });
      update.year = year;
    }
    if (plate !== null) update.plate = plate;
    if (color !== null) update.color = color;
    if (notes !== null) update.notes = notes;

    const r = await col.findOneAndUpdate(
      { _id: new ObjectId(id), user_id: userId },
      { $set: update },
      { returnDocument: "after" },
    );
    if (!r) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, vehicle: publicVehicle(r as VehicleDoc & { _id: ObjectId }) });
  }

  if (event.httpMethod === "DELETE") {
    const id = event.queryStringParameters?.id || "";
    if (!ObjectId.isValid(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const r = await col.deleteOne({ _id: new ObjectId(id), user_id: userId });
    if (!r.deletedCount) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, deleted: id });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

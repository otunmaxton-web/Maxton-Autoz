/**
 * Vehicles CRUD (auth-gated). Single function handling:
 *   GET    /api/vehicles            -> list current user's vehicles
 *   POST   /api/vehicles            -> create vehicle
 *   PUT    /api/vehicles?id=<id>    -> update vehicle
 *   DELETE /api/vehicles?id=<id>    -> delete vehicle
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq } from "drizzle-orm";
import { CORS, db, schema, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

type VehicleRow = typeof schema.vehicles.$inferSelect;

function publicVehicle(v: VehicleRow) {
  return {
    id: String(v.id),
    make: v.make, model: v.model, year: v.year,
    plate: v.plate, color: v.color, notes: v.notes,
    // 2026-Q2 unification: expose numeric mirror + kobo default so the mobile
    // emergency-rescue dispatch flow can read prices without re-parsing strings.
    year_int: v.yearInt ?? (v.year ? parseInt(v.year, 10) || null : null),
    kobo_price_default: v.koboPriceDefault ?? null,
    legacy_fastapi_id: v.legacyFastapiId ?? null,
    created_at: new Date(v.createdAt).toISOString(),
    updated_at: new Date(v.updatedAt).toISOString(),
  };
}

function clean(p: any, field: string, max: number, required = false): string | null {
  const v = String(p?.[field] ?? "").trim();
  if (required && !v) return null;
  if (v.length > max) return null;
  return v;
}

function idParam(event: HandlerEvent): number | null {
  const raw = event.queryStringParameters?.id || "";
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = String(auth.user.id);

  if (event.httpMethod === "GET") {
    const rows = await db.select().from(schema.vehicles)
      .where(eq(schema.vehicles.userId, userId))
      .orderBy(desc(schema.vehicles.createdAt))
      .limit(100);
    return jsonResponse(200, { ok: true, vehicles: rows.map(publicVehicle) });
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

    // 2026-Q2 unification: optional mobile-bridge fields
    const legacyId = typeof body.legacy_fastapi_id === "number" ? body.legacy_fastapi_id : null;
    const koboPrice = typeof body.kobo_price_default === "number" ? body.kobo_price_default : null;
    const yearInt = year ? parseInt(year, 10) : (typeof body.year_int === "number" ? body.year_int : null);

    const rows = await db.insert(schema.vehicles)
      .values({ userId, make, model, year, plate, color, notes,
        legacyFastapiId: legacyId,
        koboPriceDefault: koboPrice,
        yearInt,
      })
      .returning();
    return jsonResponse(201, { ok: true, vehicle: publicVehicle(rows[0]) });
  }

  if (event.httpMethod === "PUT" || event.httpMethod === "PATCH") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<Record<string, unknown>>(event) || {};
    const update: Partial<VehicleRow> = { updatedAt: new Date() };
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

    const rows = await db.update(schema.vehicles)
      .set(update)
      .where(and(eq(schema.vehicles.id, id), eq(schema.vehicles.userId, userId)))
      .returning();
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, vehicle: publicVehicle(rows[0]) });
  }

  if (event.httpMethod === "DELETE") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const rows = await db.delete(schema.vehicles)
      .where(and(eq(schema.vehicles.id, id), eq(schema.vehicles.userId, userId)))
      .returning({ id: schema.vehicles.id });
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, deleted: String(id) });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

export const handler = wrapHandler(inner);

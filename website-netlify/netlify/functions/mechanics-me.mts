/**
 * Mechanic self-service endpoint.
 *
 *   GET  /api/mechanics/me        -> read my mechanic profile
 *   POST /api/mechanics/me/location  -> update lat/lng + online toggle
 *
 * Routed under a single function for simpler netlify.toml. Sub-action is
 * selected by HTTP method (POST always = location update, no other writes).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import {
  CORS,
  db,
  schema,
  jsonResponse,
  parseBody,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = Number(auth.user.id);

  const rows = await db.select().from(schema.mechanics).where(eq(schema.mechanics.userId, userId)).limit(1);
  if (!rows.length) return jsonResponse(404, { ok: false, error: "not_a_mechanic" });
  const mechanic = rows[0];

  if (event.httpMethod === "GET") {
    return jsonResponse(200, { ok: true, mechanic: serializeMechanic(mechanic) });
  }

  if (event.httpMethod === "POST") {
    if (mechanic.status !== "approved") {
      return jsonResponse(403, { ok: false, error: "mechanic_not_approved" });
    }
    const body = parseBody<{ lat?: unknown; lng?: unknown; online?: unknown }>(event) || {};
    const lat = typeof body.lat === "number" && isFinite(body.lat) && body.lat >= -90 && body.lat <= 90 ? body.lat : null;
    const lng = typeof body.lng === "number" && isFinite(body.lng) && body.lng >= -180 && body.lng <= 180 ? body.lng : null;
    const online = typeof body.online === "boolean" ? body.online : undefined;

    const update: Partial<typeof schema.mechanics.$inferInsert> = { updatedAt: new Date(), lastSeenAt: new Date() };
    if (lat !== null) update.lat = String(lat);
    if (lng !== null) update.lng = String(lng);
    if (online !== undefined) update.online = online;

    const updated = await db.update(schema.mechanics)
      .set(update)
      .where(eq(schema.mechanics.id, mechanic.id))
      .returning();
    return jsonResponse(200, { ok: true, mechanic: serializeMechanic(updated[0]) });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

function serializeMechanic(m: typeof schema.mechanics.$inferSelect) {
  return {
    id: String(m.id),
    user_id: String(m.userId),
    status: m.status,
    online: m.online,
    lat: m.lat ? Number(m.lat) : null,
    lng: m.lng ? Number(m.lng) : null,
    rating: m.rating ? Number(m.rating) : null,
    specialties: m.specialties || [],
    docs: m.docs || {},
    last_seen_at: m.lastSeenAt ? new Date(m.lastSeenAt).toISOString() : null,
    created_at: new Date(m.createdAt).toISOString(),
    updated_at: new Date(m.updatedAt).toISOString(),
  };
}

export const handler = wrapHandler(inner);

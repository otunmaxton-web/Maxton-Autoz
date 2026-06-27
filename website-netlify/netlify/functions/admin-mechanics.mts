/**
 * Admin-only mechanic management.
 *
 *   GET  /api/admin/mechanics                         -> list (filter ?status=pending|approved|suspended)
 *   POST /api/admin/mechanics?op=approve&id=<id>      -> approve a pending mechanic
 *   POST /api/admin/mechanics?op=suspend&id=<id>      -> suspend an approved mechanic
 *
 * Auth: requires role in {admin, super_admin}. Dispatcher does NOT have
 * approval rights -- that's an operations decision, not a dispatch one.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc, eq } from "drizzle-orm";
import {
  CORS,
  db,
  schema,
  jsonResponse,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isAdmin } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isAdmin(auth.user.role)) {
    return jsonResponse(403, { ok: false, error: "forbidden" });
  }

  if (event.httpMethod === "GET") {
    const statusFilter = (event.queryStringParameters?.status || "").toLowerCase();
    const allowed = ["pending", "approved", "suspended"];
    const q = db.select().from(schema.mechanics).orderBy(desc(schema.mechanics.createdAt)).limit(200);
    const rows = allowed.includes(statusFilter)
      ? await db.select().from(schema.mechanics).where(eq(schema.mechanics.status, statusFilter)).orderBy(desc(schema.mechanics.createdAt)).limit(200)
      : await q;
    return jsonResponse(200, { ok: true, mechanics: rows.map(serializeMechanic) });
  }

  if (event.httpMethod === "POST") {
    const op = (event.queryStringParameters?.op || "").toLowerCase();
    const idRaw = event.queryStringParameters?.id || "";
    const id = Number(idRaw);
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });

    const rows = await db.select().from(schema.mechanics).where(eq(schema.mechanics.id, id)).limit(1);
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    const current = rows[0];

    let next: string;
    if (op === "approve") next = "approved";
    else if (op === "suspend") next = "suspended";
    else return jsonResponse(400, { ok: false, error: "invalid_op" });

    if (current.status === next) {
      return jsonResponse(200, { ok: true, no_change: true, mechanic: serializeMechanic(current) });
    }

    const updated = await db.update(schema.mechanics)
      .set({ status: next, updatedAt: new Date(), online: next === "approved" ? current.online : false })
      .where(eq(schema.mechanics.id, id))
      .returning();

    log.info("mechanic-status-changed", { event, user: String(auth.user.id), mechanic_id: String(id), from: current.status, to: next });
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

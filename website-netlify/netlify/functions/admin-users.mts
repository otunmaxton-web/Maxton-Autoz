/**
 * Admin: users CRUD-ish.
 *   GET /api/admin/users          -> list (max 200, basic search via ?q=)
 *   PATCH /api/admin/users?id=xxx -> { role: "user"|"admin" }
 *   DELETE /api/admin/users?id=xx -> remove user
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc, eq, ilike, or } from "drizzle-orm";
import { CORS, db, schema, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

function idParam(event: HandlerEvent): number | null {
  const n = Number(event.queryStringParameters?.id || "");
  return Number.isInteger(n) && n > 0 ? n : null;
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  if (event.httpMethod === "GET") {
    const q = (event.queryStringParameters?.q || "").trim();
    const rows = await db.select({
      id: schema.users.id, email: schema.users.email, name: schema.users.name,
      phone: schema.users.phone, role: schema.users.role, createdAt: schema.users.createdAt,
    }).from(schema.users)
      .where(q ? or(ilike(schema.users.email, `%${q}%`), ilike(schema.users.name, `%${q}%`)) : undefined)
      .orderBy(desc(schema.users.createdAt))
      .limit(200);
    return jsonResponse(200, {
      ok: true,
      users: rows.map((u) => ({
        id: String(u.id), email: u.email, name: u.name, phone: u.phone,
        role: u.role, created_at: new Date(u.createdAt).toISOString(),
      })),
    });
  }

  if (event.httpMethod === "PATCH" || event.httpMethod === "PUT") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<{ role?: string }>(event) || {};
    const role = String(body.role || "").trim();
    if (role !== "user" && role !== "admin") return jsonResponse(400, { ok: false, error: "invalid_role" });
    if (id === auth.user.id && role !== "admin") {
      return jsonResponse(400, { ok: false, error: "cannot_demote_self" });
    }
    const rows = await db.update(schema.users).set({ role }).where(eq(schema.users.id, id)).returning();
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    const r = rows[0];
    return jsonResponse(200, {
      ok: true,
      user: { id: String(r.id), email: r.email, name: r.name, phone: r.phone, role: r.role, created_at: new Date(r.createdAt).toISOString() },
    });
  }

  if (event.httpMethod === "DELETE") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    if (id === auth.user.id) return jsonResponse(400, { ok: false, error: "cannot_delete_self" });
    const rows = await db.delete(schema.users).where(eq(schema.users.id, id)).returning({ id: schema.users.id });
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, deleted: String(id) });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

export const handler = wrapHandler(inner);

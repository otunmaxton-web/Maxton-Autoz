/**
 * Admin: contact-form inbox.
 *
 *   GET  /api/admin/contacts?status=new|read|replied|archived&q=
 *        → { ok, contacts, counts }
 *   POST /api/admin/contacts   Body: { id, status }
 *        → flips status (new → read → replied → archived)
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { logAdminAction } from "./lib/admin-audit";

const STATUSES = ["new", "read", "replied", "archived"];

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  if (event.httpMethod === "GET") {
    const params = event.queryStringParameters || {};
    const status = (params.status || "").trim();
    const q = (params.q || "").trim();

    const clauses: any[] = [];
    if (status && STATUSES.includes(status)) clauses.push(eq(schema.contactMessages.status, status));
    if (q) {
      const like = `%${q.toLowerCase()}%`;
      clauses.push(or(
        ilike(schema.contactMessages.name, like),
        ilike(schema.contactMessages.email, like),
        ilike(schema.contactMessages.message, like),
      ));
    }

    const rows = await db.select().from(schema.contactMessages)
      .where(clauses.length ? and(...clauses) : undefined)
      .orderBy(desc(schema.contactMessages.createdAt))
      .limit(200);

    const counts = await db
      .select({ status: schema.contactMessages.status, count: sql<number>`cast(count(*) as int)`.as("count") })
      .from(schema.contactMessages)
      .groupBy(schema.contactMessages.status);

    return jsonResponse(200, {
      ok: true,
      contacts: rows.map((c: typeof schema.contactMessages.$inferSelect) => ({
        id: c.id,
        contact_id: c.contactId,
        name: c.name,
        email: c.email,
        phone: c.phone,
        topic: c.topic,
        message: c.message,
        status: c.status,
        source: c.source,
        created_at: new Date(c.createdAt).toISOString(),
      })),
      counts,
    });
  }

  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = parseBody<{ id?: unknown; status?: unknown }>(event) || {};
  const id = Number(body.id);
  const status = String(body.status || "").trim();
  if (!Number.isFinite(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
  if (!STATUSES.includes(status)) return jsonResponse(400, { ok: false, error: "invalid_status" });

  const rows = await db.update(schema.contactMessages)
    .set({ status })
    .where(eq(schema.contactMessages.id, id))
    .returning({ id: schema.contactMessages.id });
  if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });

  await logAdminAction(event, { id: Number(auth.user.id), email: auth.user.email }, `contact.${status}`, String(id));
  return jsonResponse(200, { ok: true, status });
};

export const handler = wrapHandler(inner);

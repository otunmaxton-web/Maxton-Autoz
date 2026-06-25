/**
 * Admin: quote_requests management.
 *   GET    /api/admin/quotes            -> list (status / q filter; include photos with ?with_photos=1)
 *   PATCH  /api/admin/quotes?id=xxx     -> { status, notes? }
 *   DELETE /api/admin/quotes?id=xxx     -> hard delete
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, ilike, or, type SQL } from "drizzle-orm";
import { CORS, db, schema, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const QUOTE_STATUSES = new Set(["new", "reviewing", "sent", "approved", "declined"]);

type QuoteRow = typeof schema.quoteRequests.$inferSelect;

function toPublic(q: QuoteRow, includePhotos: boolean) {
  return {
    id: q.quoteId || String(q.id),
    _id: String(q.id),
    name: q.name, email: q.email, phone: q.phone,
    service: q.service, vehicle: q.vehicle, description: q.description,
    photo_count: q.photoCount ?? (Array.isArray(q.photos) ? q.photos.length : 0),
    photos: includePhotos && Array.isArray(q.photos) ? q.photos : undefined,
    status: q.status || "new",
    user_id: q.userId || null,
    created_at: new Date(q.createdAt).toISOString(),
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
    const includePhotos = (event.queryStringParameters?.with_photos || "") === "1";
    const conds: SQL[] = [];
    if (status && QUOTE_STATUSES.has(status)) conds.push(eq(schema.quoteRequests.status, status));
    if (q) {
      const like = `%${q}%`;
      conds.push(or(
        ilike(schema.quoteRequests.name, like),
        ilike(schema.quoteRequests.email, like),
        ilike(schema.quoteRequests.phone, like),
        ilike(schema.quoteRequests.quoteId, like),
      )!);
    }
    const rows = await db.select().from(schema.quoteRequests)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(schema.quoteRequests.createdAt))
      .limit(200);
    return jsonResponse(200, { ok: true, quotes: rows.map((d) => toPublic(d, includePhotos)) });
  }

  if (event.httpMethod === "PATCH" || event.httpMethod === "PUT") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<{ status?: string; notes?: string }>(event) || {};
    const update: Partial<QuoteRow> = { updatedAt: new Date() };
    if (typeof body.status === "string") {
      if (!QUOTE_STATUSES.has(body.status)) return jsonResponse(400, { ok: false, error: "invalid_status" });
      update.status = body.status;
    }
    if (typeof body.notes === "string") update.adminNotes = body.notes.slice(0, 4000);
    const rows = await db.update(schema.quoteRequests).set(update).where(eq(schema.quoteRequests.id, id)).returning();
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, quote: toPublic(rows[0], false) });
  }

  if (event.httpMethod === "DELETE") {
    const id = idParam(event);
    if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const rows = await db.delete(schema.quoteRequests).where(eq(schema.quoteRequests.id, id)).returning({ id: schema.quoteRequests.id });
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, deleted: String(id) });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

export const handler = wrapHandler(inner);

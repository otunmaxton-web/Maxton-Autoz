/**
 * Admin CMS — review moderation.
 *
 *   GET    /api/admin/service-reviews             -> list pending (approved=false) reviews across all services
 *   GET    /api/admin/service-reviews?slug=:slug  -> list ALL reviews for one service
 *   PATCH  /api/admin/service-reviews             -> { id, approved? } (approve / unapprove)
 *   DELETE /api/admin/service-reviews             -> { id }
 *
 * Requires admin Bearer.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { asc, desc, eq } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { isAdmin } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isAdmin(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  if (event.httpMethod === "GET") {
    const slug = String(event.queryStringParameters?.slug || "").toLowerCase().trim();
    if (slug) {
      const rows = await db.select().from(schema.serviceReviews)
        .where(eq(schema.serviceReviews.serviceSlug, slug))
        .orderBy(desc(schema.serviceReviews.createdAt))
        .limit(200);
      return jsonResponse(200, { ok: true, reviews: rows });
    }
    // No slug -> all pending across services.
    const rows = await db.select().from(schema.serviceReviews)
      .where(eq(schema.serviceReviews.approved, false))
      .orderBy(asc(schema.serviceReviews.createdAt))
      .limit(200);
    return jsonResponse(200, { ok: true, reviews: rows });
  }

  let p: any = {};
  try { p = event.body ? JSON.parse(event.body) : {}; }
  catch { return jsonResponse(400, { ok: false, error: "invalid_json" }); }

  if (event.httpMethod === "PATCH") {
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const patch: Record<string, unknown> = {};
    if (typeof p.approved === "boolean") patch.approved = p.approved;
    if (typeof p.rating === "number") patch.rating = Math.max(1, Math.min(5, Math.round(p.rating)));
    if (typeof p.comment === "string") patch.comment = p.comment.slice(0, 1000);
    if (Object.keys(patch).length === 0) return jsonResponse(400, { ok: false, error: "no_changes" });
    const upd = await db.update(schema.serviceReviews).set(patch).where(eq(schema.serviceReviews.id, id)).returning();
    if (upd.length === 0) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, review: upd[0] });
  }

  if (event.httpMethod === "DELETE") {
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const del = await db.delete(schema.serviceReviews).where(eq(schema.serviceReviews.id, id)).returning();
    if (del.length === 0) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true });
  }

  return methodNotAllowed();
};

export const handler = wrapHandler(inner);

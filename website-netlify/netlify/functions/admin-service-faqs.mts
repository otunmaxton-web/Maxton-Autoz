/**
 * Admin CMS — FAQs CRUD per sub-service.
 *
 *   GET    /api/admin/service-faqs?slug=:slug   -> list all FAQs for a sub-service
 *   POST   /api/admin/service-faqs              -> { slug, question, answer, display_order? }
 *   PATCH  /api/admin/service-faqs              -> { id, ...partial }
 *   DELETE /api/admin/service-faqs              -> { id }
 *
 * Requires admin Bearer.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, asc, eq } from "drizzle-orm";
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
    if (!slug) return jsonResponse(400, { ok: false, error: "missing_slug" });
    const rows = await db.select().from(schema.serviceFaqs)
      .where(eq(schema.serviceFaqs.serviceSlug, slug))
      .orderBy(asc(schema.serviceFaqs.displayOrder), asc(schema.serviceFaqs.id));
    return jsonResponse(200, { ok: true, faqs: rows });
  }

  let p: any = {};
  try { p = event.body ? JSON.parse(event.body) : {}; }
  catch { return jsonResponse(400, { ok: false, error: "invalid_json" }); }

  if (event.httpMethod === "POST") {
    const slug = String(p.slug ?? "").toLowerCase().trim();
    const question = String(p.question ?? "").trim();
    const answer = String(p.answer ?? "").trim();
    const displayOrder = Number.isFinite(p.display_order) ? Math.max(0, Math.trunc(p.display_order)) : 0;
    if (!slug || !question || !answer) return jsonResponse(400, { ok: false, error: "missing_fields" });
    const ins = await db.insert(schema.serviceFaqs).values({
      serviceSlug: slug, question: question.slice(0, 240), answer: answer.slice(0, 4000), displayOrder,
    }).returning();
    return jsonResponse(200, { ok: true, faq: ins[0] });
  }

  if (event.httpMethod === "PATCH") {
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const patch: Record<string, unknown> = {};
    if (typeof p.question === "string") patch.question = p.question.trim().slice(0, 240);
    if (typeof p.answer === "string") patch.answer = p.answer.trim().slice(0, 4000);
    if (Number.isFinite(p.display_order)) patch.displayOrder = Math.max(0, Math.trunc(p.display_order));
    if (Object.keys(patch).length === 0) return jsonResponse(400, { ok: false, error: "no_changes" });
    patch.updatedAt = new Date();
    const upd = await db.update(schema.serviceFaqs).set(patch).where(eq(schema.serviceFaqs.id, id)).returning();
    if (upd.length === 0) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, faq: upd[0] });
  }

  if (event.httpMethod === "DELETE") {
    const id = Number(p.id);
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const del = await db.delete(schema.serviceFaqs).where(eq(schema.serviceFaqs.id, id)).returning();
    if (del.length === 0) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true });
  }

  return methodNotAllowed();
};

export const handler = wrapHandler(inner);

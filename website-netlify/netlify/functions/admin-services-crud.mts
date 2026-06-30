/**
 * Admin services CRUD (Phase 5B mandate).
 *
 * Manages both categories (parent_slug = null) and sub-services in a single
 * endpoint, routed by HTTP method + ?op= query string:
 *
 *   POST   /api/admin/services                       -> create (category or sub)
 *   PATCH  /api/admin/services?id=N                  -> update fields
 *   DELETE /api/admin/services?id=N                  -> delete (cascades features)
 *   POST   /api/admin/services?op=toggle&id=N        -> flip is_active
 *   POST   /api/admin/services?op=reorder            -> body: { items: [{id, display_order}, ...] }
 *   POST   /api/admin/services?op=features&id=N      -> body: { features: ["feat1", "feat2"] } replaces all
 *
 * Auth: requires role admin or super_admin (isAdmin helper).
 *
 * Body fields accepted on POST/PATCH (all optional except slug+name on create):
 *   slug, parent_slug, category, name, short_description, description, icon,
 *   image_url, base_price_kobo, min_price_kobo, max_price_kobo,
 *   weekly_price_kobo, monthly_price_kobo, estimated_duration_min,
 *   custom_quote, is_active, display_order
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq, inArray } from "drizzle-orm";
import {
  CORS,
  db,
  schema,
  jsonResponse,
  parseBody,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isAdmin } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";
import { logAdminAction } from "./lib/admin-audit";

type Body = {
  slug?: string; parent_slug?: string | null; category?: string;
  name?: string; short_description?: string; description?: string;
  icon?: string; image_url?: string;
  base_price_kobo?: number | null; min_price_kobo?: number | null; max_price_kobo?: number | null;
  weekly_price_kobo?: number | null; monthly_price_kobo?: number | null;
  estimated_duration_min?: number | null; custom_quote?: boolean;
  /** Phase 5 dynamic-form schema. JSON array of field descriptors. */
  booking_fields?: unknown[];
  /** A.2 — Cloudinary gallery URLs. Array of strings. */
  gallery_images?: string[];
  is_active?: boolean; display_order?: number;
  items?: Array<{ id: number; display_order: number }>;
  features?: string[];
};

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isAdmin(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  const op = (event.queryStringParameters?.op || "").toLowerCase();
  const idRaw = event.queryStringParameters?.id || "";
  const id = Number(idRaw);
  const body = (parseBody<Body>(event) || {}) as Body;
  const now = new Date();

  // ─── op=reorder (POST) ───────────────────────────────────────────────
  if (event.httpMethod === "POST" && op === "reorder") {
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return jsonResponse(400, { ok: false, error: "items_required" });
    }
    for (const it of body.items) {
      const n = Number(it.id);
      const pos = Number(it.display_order);
      if (!Number.isInteger(n) || n <= 0 || !Number.isInteger(pos)) continue;
      await db.update(schema.services).set({ position: pos, updatedAt: now }).where(eq(schema.services.id, n));
    }
    log.info("services-reorder", { event, user: String(auth.user.id), count: body.items.length });
    return jsonResponse(200, { ok: true, reordered: body.items.length });
  }

  // ─── op=toggle (POST) ────────────────────────────────────────────────
  if (event.httpMethod === "POST" && op === "toggle") {
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const rows = await db.select().from(schema.services).where(eq(schema.services.id, id)).limit(1);
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    const next = !rows[0].active;
    await db.update(schema.services).set({ active: next, updatedAt: now }).where(eq(schema.services.id, id));
    log.info("services-toggle", { event, user: String(auth.user.id), id: String(id), to: String(next) });
    return jsonResponse(200, { ok: true, id: String(id), is_active: next });
  }

  // ─── op=features (POST) ──────────────────────────────────────────────
  if (event.httpMethod === "POST" && op === "features") {
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const rows = await db.select().from(schema.services).where(eq(schema.services.id, id)).limit(1);
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });
    const slug = rows[0].slug;
    const features = Array.isArray(body.features)
      ? body.features.filter((f): f is string => typeof f === "string" && f.length > 0 && f.length <= 120).slice(0, 30)
      : [];
    await db.delete(schema.serviceFeatures).where(eq(schema.serviceFeatures.serviceSlug, slug));
    for (let i = 0; i < features.length; i++) {
      await db.insert(schema.serviceFeatures).values({ serviceSlug: slug, featureName: features[i], displayOrder: i, updatedAt: now });
    }
    log.info("services-features-set", { event, user: String(auth.user.id), service_slug: slug, count: features.length });
    return jsonResponse(200, { ok: true, service_slug: slug, features });
  }

  // ─── POST create ─────────────────────────────────────────────────────
  if (event.httpMethod === "POST") {
    if (!body.slug || !body.name) return jsonResponse(400, { ok: false, error: "slug_and_name_required" });
    const existing = await db.select().from(schema.services).where(eq(schema.services.slug, body.slug)).limit(1);
    if (existing.length) return jsonResponse(409, { ok: false, error: "slug_already_exists", id: String(existing[0].id) });

    const inserted = await db.insert(schema.services).values({
      slug: body.slug,
      parentSlug: body.parent_slug || null,
      category: body.category || "",
      name: body.name,
      shortDescription: body.short_description || "",
      description: body.description || "",
      icon: body.icon || "",
      imageUrl: body.image_url || "",
      basePriceKobo: body.base_price_kobo ?? null,
      marketLowKobo: body.min_price_kobo ?? null,
      marketHighKobo: body.max_price_kobo ?? null,
      weeklyPriceKobo: body.weekly_price_kobo ?? null,
      monthlyPriceKobo: body.monthly_price_kobo ?? null,
      etaMin: body.estimated_duration_min ?? null,
      customQuote: body.custom_quote ?? false,
      bookingFields: Array.isArray(body.booking_fields) ? body.booking_fields : [],
      galleryImages: Array.isArray(body.gallery_images) ? body.gallery_images.filter((u) => typeof u === "string").slice(0, 24) : [],
      active: body.is_active ?? true,
      position: body.display_order ?? 0,
      updatedAt: now,
    }).returning();

    log.info("services-created", { event, user: String(auth.user.id), slug: body.slug, id: String(inserted[0].id) });
    await logAdminAction(event, auth.user, "services.create", String(inserted[0].id), { slug: body.slug, name: body.name });
    return jsonResponse(201, { ok: true, service: serialize(inserted[0]) });
  }

  // ─── PATCH update ────────────────────────────────────────────────────
  if (event.httpMethod === "PATCH") {
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const rows = await db.select().from(schema.services).where(eq(schema.services.id, id)).limit(1);
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });

    const update: Partial<typeof schema.services.$inferInsert> = { updatedAt: now };
    if (body.parent_slug !== undefined) update.parentSlug = body.parent_slug || null;
    if (body.category !== undefined) update.category = body.category;
    if (body.name !== undefined) update.name = body.name;
    if (body.short_description !== undefined) update.shortDescription = body.short_description;
    if (body.description !== undefined) update.description = body.description;
    if (body.icon !== undefined) update.icon = body.icon;
    if (body.image_url !== undefined) update.imageUrl = body.image_url;
    if (body.base_price_kobo !== undefined) update.basePriceKobo = body.base_price_kobo;
    if (body.min_price_kobo !== undefined) update.marketLowKobo = body.min_price_kobo;
    if (body.max_price_kobo !== undefined) update.marketHighKobo = body.max_price_kobo;
    if (body.weekly_price_kobo !== undefined) update.weeklyPriceKobo = body.weekly_price_kobo;
    if (body.monthly_price_kobo !== undefined) update.monthlyPriceKobo = body.monthly_price_kobo;
    if (body.estimated_duration_min !== undefined) update.etaMin = body.estimated_duration_min;
    if (body.custom_quote !== undefined) update.customQuote = body.custom_quote;
    if (body.booking_fields !== undefined) update.bookingFields = Array.isArray(body.booking_fields) ? body.booking_fields : [];
    if (body.gallery_images !== undefined) update.galleryImages = Array.isArray(body.gallery_images) ? body.gallery_images.filter((u) => typeof u === "string").slice(0, 24) : [];
    if (body.is_active !== undefined) update.active = body.is_active;
    if (body.display_order !== undefined) update.position = body.display_order;

    const updated = await db.update(schema.services).set(update).where(eq(schema.services.id, id)).returning();
    log.info("services-updated", { event, user: String(auth.user.id), id: String(id), fields: Object.keys(update).length - 1 });
    await logAdminAction(event, auth.user, "services.update", String(id), { fields: Object.keys(update) });
    return jsonResponse(200, { ok: true, service: serialize(updated[0]) });
  }

  // ─── DELETE ──────────────────────────────────────────────────────────
  if (event.httpMethod === "DELETE") {
    if (!Number.isInteger(id) || id <= 0) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const rows = await db.select().from(schema.services).where(eq(schema.services.id, id)).limit(1);
    if (!rows.length) return jsonResponse(404, { ok: false, error: "not_found" });

    const target = rows[0];
    // Cascade: if deleting a category, also delete subs + their features.
    if (!target.parentSlug) {
      const subs = await db.select().from(schema.services).where(eq(schema.services.parentSlug, target.slug));
      const subSlugs = subs.map((s) => s.slug);
      if (subSlugs.length) {
        await db.delete(schema.serviceFeatures).where(inArray(schema.serviceFeatures.serviceSlug, subSlugs));
        await db.delete(schema.services).where(eq(schema.services.parentSlug, target.slug));
      }
    }
    await db.delete(schema.serviceFeatures).where(eq(schema.serviceFeatures.serviceSlug, target.slug));
    await db.delete(schema.services).where(eq(schema.services.id, id));

    log.info("services-deleted", { event, user: String(auth.user.id), id: String(id), slug: target.slug, was_category: !target.parentSlug });
    await logAdminAction(event, auth.user, "services.delete", String(id), { slug: target.slug, was_category: !target.parentSlug });
    return jsonResponse(200, { ok: true, id: String(id) });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

function serialize(r: typeof schema.services.$inferSelect) {
  return {
    id: String(r.id),
    slug: r.slug,
    parent_slug: r.parentSlug || "",
    category: r.category,
    name: r.name,
    short_description: r.shortDescription,
    description: r.description,
    icon: r.icon,
    image_url: r.imageUrl,
    base_price_kobo: r.basePriceKobo,
    min_price_kobo: r.marketLowKobo,
    max_price_kobo: r.marketHighKobo,
    weekly_price_kobo: r.weeklyPriceKobo,
    monthly_price_kobo: r.monthlyPriceKobo,
    custom_quote: r.customQuote,
    booking_fields: Array.isArray(r.bookingFields) ? r.bookingFields : [],
    gallery_images: Array.isArray(r.galleryImages) ? r.galleryImages : [],
    estimated_duration_min: r.etaMin,
    is_active: r.active,
    display_order: r.position,
  };
}

export const handler = wrapHandler(inner);

/**
 * Public service catalog endpoint.
 *
 * Mounted under three routes via netlify.toml:
 *
 *   GET /api/v2/services              -> hierarchical: categories with nested subservices
 *   GET /api/services                 -> categories ONLY (flat array)
 *   GET /api/services?category=<slug> -> sub-services of a specific category
 *   GET /api/service?id=<id|slug>     -> single service detail with features
 *
 * The router selects which shape to return based on:
 *   - the `mode` query param injected by netlify.toml redirect splats
 *   - or explicit `?service_id`, `?category` query strings
 *
 * No auth required -- catalog is public so customers can browse before login.
 * Falls back to the static seed if the `services` table is empty so a fresh
 * deploy never shows an empty catalog.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { asc, eq, inArray, isNull } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { SERVICE_SEED } from "../../lib/service-seed";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const q = event.queryStringParameters || {};
  const mode = (q.mode || "").toLowerCase();        // "v2" | "categories" | "category" | "service" | ""
  let categorySlug = (q.category || "").toLowerCase();
  let serviceId = q.service_id || "";

  // ─── Defensive path parser ────────────────────────────────────────────
  // Netlify redirects with `:placeholder` splats sometimes drop the captured
  // value in production (especially when the redirect chain has multiple
  // hops). Fall back to parsing `event.path` ourselves so requests to
  // `/api/services/light_duty_tow` and `/api/service/mm_brake_service`
  // always resolve correctly.
  const rawPath = (event.path || "").toLowerCase();
  if (!categorySlug) {
    const m = rawPath.match(/\/api\/services\/([^/?]+)\/?$/);
    if (m && m[1] && m[1] !== "v2") categorySlug = m[1];
  }
  if (!serviceId) {
    const m = rawPath.match(/\/api\/service\/([^/?]+)\/?$/);
    if (m && m[1]) serviceId = m[1];
  }

  // ─── 1. Single-service detail (with features) ─────────────────────────
  if (mode === "service" || serviceId) {
    return serveServiceDetail(serviceId);
  }

  // ─── 2. Sub-services of a category ────────────────────────────────────
  if (mode === "category" || categorySlug) {
    return serveCategorySubs(categorySlug);
  }

  // ─── 3. Flat categories list ──────────────────────────────────────────
  if (mode === "categories") {
    return serveCategoriesFlat();
  }

  // ─── 4. Default: full hierarchical tree (legacy /api/v2/services) ─────
  return serveHierarchy();
};

// ─── Helpers ───────────────────────────────────────────────────────────

function serializeCategory(r: typeof schema.services.$inferSelect) {
  return {
    id: String(r.id),
    slug: r.slug,
    category: r.category,
    name: r.name,
    short_description: r.shortDescription,
    description: r.description,
    icon: r.icon,
    image_url: r.imageUrl,
    is_active: r.active,
    display_order: r.position,
  };
}

function serializeSub(r: typeof schema.services.$inferSelect, features: string[] = []) {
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
    /** A.2 — multi-image gallery. May be empty; UI falls back to image_url. */
    gallery_images: Array.isArray(r.galleryImages) ? r.galleryImages : [],
    base_price_kobo: r.basePriceKobo,
    min_price_kobo: r.marketLowKobo,
    max_price_kobo: r.marketHighKobo,
    weekly_price_kobo: r.weeklyPriceKobo,
    monthly_price_kobo: r.monthlyPriceKobo,
    custom_quote: r.customQuote,
    estimated_duration_min: r.etaMin,
    booking_fields: Array.isArray(r.bookingFields) ? r.bookingFields : [],
    is_active: r.active,
    display_order: r.position,
    features,
  };
}

async function loadFeaturesFor(slugs: string[]): Promise<Map<string, string[]>> {
  if (slugs.length === 0) return new Map();
  const rows = await db.select().from(schema.serviceFeatures)
    .where(inArray(schema.serviceFeatures.serviceSlug, slugs))
    .orderBy(asc(schema.serviceFeatures.serviceSlug), asc(schema.serviceFeatures.displayOrder));
  const m = new Map<string, string[]>();
  for (const f of rows) {
    if (!m.has(f.serviceSlug)) m.set(f.serviceSlug, []);
    m.get(f.serviceSlug)!.push(f.featureName);
  }
  return m;
}

async function serveCategoriesFlat() {
  const rows = await db.select().from(schema.services)
    .where(isNull(schema.services.parentSlug))
    .orderBy(asc(schema.services.position), asc(schema.services.id));
  if (rows.length === 0) {
    // Seed fallback
    return jsonResponse(200, {
      ok: true, source: "seed_fallback",
      categories: SERVICE_SEED.map((s, i) => ({
        id: String(i + 1), slug: s.slug, category: s.category, name: s.name,
        short_description: s.short_description, description: s.description,
        icon: s.icon, image_url: s.image_url ?? "", is_active: true, display_order: i,
      })),
    });
  }
  return jsonResponse(200, { ok: true, source: "db", categories: rows.filter((r) => r.active).map(serializeCategory) });
}

async function serveCategorySubs(slug: string) {
  if (!slug) return jsonResponse(400, { ok: false, error: "missing_category_slug" });

  // Validate category exists.
  const cat = await db.select().from(schema.services).where(eq(schema.services.slug, slug)).limit(1);
  if (cat.length === 0) {
    // Seed fallback - look in static seed for slug match.
    const seedCat = SERVICE_SEED.find((s) => s.slug === slug);
    if (!seedCat) return jsonResponse(404, { ok: false, error: "category_not_found" });
    return jsonResponse(200, {
      ok: true, source: "seed_fallback",
      category: { slug: seedCat.slug, name: seedCat.name, short_description: seedCat.short_description, description: seedCat.description, icon: seedCat.icon },
      subservices: seedCat.subservices.map((sub, j) => ({
        id: String(j + 1), slug: sub.slug, parent_slug: seedCat.slug, name: sub.name,
        short_description: sub.short_description, description: sub.description,
        base_price_kobo: sub.base_price_kobo, min_price_kobo: sub.min_price_kobo,
        max_price_kobo: sub.max_price_kobo, weekly_price_kobo: sub.weekly_price_kobo ?? null,
        monthly_price_kobo: sub.monthly_price_kobo ?? null, custom_quote: sub.custom_quote ?? false,
        estimated_duration_min: sub.estimated_duration_min, is_active: true, display_order: j,
        features: sub.features || [],
      })),
    });
  }
  const category = cat[0];

  const subs = await db.select().from(schema.services)
    .where(eq(schema.services.parentSlug, slug))
    .orderBy(asc(schema.services.position), asc(schema.services.id));
  const subSlugs = subs.map((s) => s.slug);
  const features = await loadFeaturesFor(subSlugs);

  return jsonResponse(200, {
    ok: true, source: "db",
    category: serializeCategory(category),
    subservices: subs.filter((s) => s.active).map((s) => serializeSub(s, features.get(s.slug) || [])),
  });
}

async function serveServiceDetail(idOrSlug: string) {
  if (!idOrSlug) return jsonResponse(400, { ok: false, error: "missing_service_id" });
  const numericId = Number(idOrSlug);

  // Try DB by id then slug.
  let row;
  if (Number.isInteger(numericId) && numericId > 0) {
    const r = await db.select().from(schema.services).where(eq(schema.services.id, numericId)).limit(1);
    row = r[0];
  }
  if (!row) {
    const r = await db.select().from(schema.services).where(eq(schema.services.slug, idOrSlug)).limit(1);
    row = r[0];
  }

  if (!row) {
    // Seed fallback.
    for (const cat of SERVICE_SEED) {
      const sub = cat.subservices.find((s) => s.slug === idOrSlug);
      if (sub) {
        return jsonResponse(200, {
          ok: true, source: "seed_fallback",
          service: { ...sub, parent_slug: cat.slug, parent_name: cat.name, features: sub.features || [], gallery_images: [], faqs: [], reviews: [], avg_rating: 0, review_count: 0, related: [] },
        });
      }
    }
    return jsonResponse(404, { ok: false, error: "service_not_found" });
  }

  const featuresMap = await loadFeaturesFor([row.slug]);
  const parent = row.parentSlug ? await db.select().from(schema.services).where(eq(schema.services.slug, row.parentSlug)).limit(1) : [];

  // A.2 — Pull FAQs (all, ordered) and approved reviews (latest 20) in parallel.
  const [faqRows, reviewRows, siblings] = await Promise.all([
    db.select().from(schema.serviceFaqs)
      .where(eq(schema.serviceFaqs.serviceSlug, row.slug))
      .orderBy(asc(schema.serviceFaqs.displayOrder), asc(schema.serviceFaqs.id)),
    db.select().from(schema.serviceReviews)
      .where(eq(schema.serviceReviews.serviceSlug, row.slug))
      .orderBy(asc(schema.serviceReviews.approved)) // approved=false first if any? we'll filter in code
      .limit(50),
    // Related = up to 4 active sub-services in the same category, excluding self.
    row.parentSlug
      ? db.select().from(schema.services)
          .where(eq(schema.services.parentSlug, row.parentSlug))
          .orderBy(asc(schema.services.position), asc(schema.services.id))
      : Promise.resolve([] as typeof schema.services.$inferSelect[]),
  ]);

  const approved = reviewRows.filter((r) => r.approved);
  const avgRating = approved.length === 0 ? 0
    : Math.round((approved.reduce((s, r) => s + (r.rating || 0), 0) / approved.length) * 10) / 10;

  const related = (siblings as typeof schema.services.$inferSelect[])
    .filter((s) => s.slug !== row!.slug && s.active)
    .slice(0, 4)
    .map((s) => ({
      id: String(s.id),
      slug: s.slug,
      name: s.name,
      short_description: s.shortDescription,
      icon: s.icon,
      image_url: s.imageUrl,
      base_price_kobo: s.basePriceKobo,
      estimated_duration_min: s.etaMin,
      custom_quote: s.customQuote,
    }));

  return jsonResponse(200, {
    ok: true, source: "db",
    service: {
      ...serializeSub(row, featuresMap.get(row.slug) || []),
      parent_name: parent[0]?.name ?? "",
      faqs: faqRows.map((f) => ({ id: f.id, question: f.question, answer: f.answer })),
      reviews: approved.slice(0, 12).map((r) => ({
        id: r.id,
        name: r.customerName || "Verified customer",
        rating: r.rating,
        comment: r.comment,
        photo_url: r.photoUrl || null,
        created_at: r.createdAt,
      })),
      avg_rating: avgRating,
      review_count: approved.length,
      related,
    },
  });
}

async function serveHierarchy() {
  const allRows = await db.select().from(schema.services).where(eq(schema.services.active, true)).orderBy(asc(schema.services.position), asc(schema.services.id));
  if (allRows.length === 0) {
    return jsonResponse(200, {
      ok: true, source: "seed_fallback",
      services: SERVICE_SEED.map((s, i) => ({
        id: String(i + 1), slug: s.slug, category: s.category, name: s.name,
        short_description: s.short_description, description: s.description, icon: s.icon,
        image_url: s.image_url ?? "", is_active: true, display_order: i,
        subservices: s.subservices.map((sub, j) => ({
          id: `${i}_${j}`, slug: sub.slug, parent_slug: s.slug, name: sub.name,
          short_description: sub.short_description, description: sub.description,
          base_price_kobo: sub.base_price_kobo, min_price_kobo: sub.min_price_kobo,
          max_price_kobo: sub.max_price_kobo, weekly_price_kobo: sub.weekly_price_kobo ?? null,
          monthly_price_kobo: sub.monthly_price_kobo ?? null, custom_quote: sub.custom_quote ?? false,
          estimated_duration_min: sub.estimated_duration_min, is_active: true, display_order: j,
          features: sub.features || [],
        })),
      })),
    });
  }

  const roots = allRows.filter((r) => !r.parentSlug);
  const subSlugs = allRows.filter((r) => r.parentSlug).map((r) => r.slug);
  const features = await loadFeaturesFor(subSlugs);

  const bySlug = new Map(roots.map((r) => [r.slug, { ...serializeCategory(r), subservices: [] as ReturnType<typeof serializeSub>[] }]));
  for (const r of allRows) {
    if (!r.parentSlug) continue;
    const parent = bySlug.get(r.parentSlug);
    if (parent) parent.subservices.push(serializeSub(r, features.get(r.slug) || []));
  }
  for (const v of bySlug.values()) v.subservices.sort((a, b) => a.display_order - b.display_order || a.id.localeCompare(b.id));

  return jsonResponse(200, { ok: true, source: "db", services: Array.from(bySlug.values()) });
}

export const handler = wrapHandler(inner);

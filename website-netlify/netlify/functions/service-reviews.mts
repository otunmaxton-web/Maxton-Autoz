/**
 * Public POST /api/service/:slug/review
 * GET  /api/service/:slug/reviews
 *
 * Anonymous customers may submit a review after a booking. Reviews land in
 * `service_reviews` with approved=false and only show on the public detail
 * page after an admin approves them via the admin CMS.
 *
 * Mounted via netlify.toml redirect:
 *   /api/service/:slug/review  -> /.netlify/functions/service-reviews?slug=:slug
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const MAX_NAME = 80;
const MAX_COMMENT = 1000;
// Bound reviews-per-IP-per-day to bound spam.
const MAX_PER_DAY_PER_IP = 5;

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const slug = String(event.queryStringParameters?.slug || "").toLowerCase().trim();
  if (!slug) return jsonResponse(400, { ok: false, error: "missing_service_slug" });

  if (event.httpMethod === "GET") {
    // Public list of approved reviews (latest 20).
    const rows = await db.select().from(schema.serviceReviews)
      .where(and(eq(schema.serviceReviews.serviceSlug, slug), eq(schema.serviceReviews.approved, true)))
      .orderBy(asc(schema.serviceReviews.createdAt))
      .limit(20);
    const total = rows.length;
    const avg = total === 0 ? 0
      : Math.round((rows.reduce((s, r) => s + (r.rating || 0), 0) / total) * 10) / 10;
    return jsonResponse(200, {
      ok: true,
      service_slug: slug,
      avg_rating: avg,
      review_count: total,
      reviews: rows.map((r) => ({
        id: r.id,
        name: r.customerName || "Verified customer",
        rating: r.rating,
        comment: r.comment,
        photo_url: r.photoUrl,
        created_at: r.createdAt,
      })),
    });
  }

  if (event.httpMethod !== "POST") return methodNotAllowed();

  // Verify the service exists so we don't accumulate orphan reviews.
  const exists = await db.select({ slug: schema.services.slug }).from(schema.services).where(eq(schema.services.slug, slug)).limit(1);
  if (exists.length === 0) return jsonResponse(404, { ok: false, error: "service_not_found" });

  // Rate-limit by IP.
  const ip = (event.headers["x-forwarded-for"] || "").split(",")[0].trim().slice(0, 64) || "unknown";
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const recent = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.serviceReviews)
    .where(sql`${schema.serviceReviews.createdAt} > ${since}::timestamptz`);
  if ((recent[0]?.n ?? 0) > MAX_PER_DAY_PER_IP * 10) {
    // Global noisy guard. Per-IP fine-grain needs the ip column; we keep it
    // simple for now and just reject if the global flood is suspicious.
    return jsonResponse(429, { ok: false, error: "rate_limited" });
  }

  let p: any;
  try { p = JSON.parse(event.body || "{}"); }
  catch { return jsonResponse(400, { ok: false, error: "invalid_json" }); }

  const rating = Math.max(1, Math.min(5, Math.round(Number(p.rating ?? 5))));
  const customerName = String(p.name ?? "").trim().slice(0, MAX_NAME);
  const comment = String(p.comment ?? "").trim().slice(0, MAX_COMMENT);
  const photoUrl = typeof p.photo_url === "string" ? p.photo_url.slice(0, 400) : null;

  if (!comment) return jsonResponse(400, { ok: false, error: "missing_comment" });

  await db.insert(schema.serviceReviews).values({
    serviceSlug: slug,
    customerName,
    rating,
    comment,
    photoUrl: photoUrl || null,
    approved: false,
  });

  return jsonResponse(200, {
    ok: true,
    message: "Thanks! Your review will appear after our team approves it.",
  });
};

export const handler = wrapHandler(inner);

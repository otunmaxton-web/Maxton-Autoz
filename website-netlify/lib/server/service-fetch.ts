/**
 * Server-side service-detail fetcher used by the customer-facing Next.js
 * service detail page (/app/services/[slug]/page.tsx).
 *
 * Calls Drizzle directly so SSR avoids a wasted HTTP hop to the Netlify
 * function. The shape is intentionally identical to what the public
 * /api/service/:slug endpoint returns (modulo source key).
 *
 * If the slug isn't in the DB and isn't in the seed catalog, returns null
 * so the caller can render a 404.
 */
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { SERVICE_SEED } from "@/lib/service-seed";

export type ServiceDetailDTO = {
  source: "db" | "seed_fallback";
  id: string;
  slug: string;
  parent_slug: string;
  parent_name: string;
  category: string;
  name: string;
  short_description: string;
  description: string;
  icon: string;
  image_url: string;
  gallery_images: string[];
  base_price_kobo: number | null;
  min_price_kobo: number | null;
  max_price_kobo: number | null;
  weekly_price_kobo: number | null;
  monthly_price_kobo: number | null;
  custom_quote: boolean;
  estimated_duration_min: number | null;
  features: string[];
  booking_fields: unknown[];
  faqs: { id: number; question: string; answer: string }[];
  reviews: {
    id: number;
    name: string;
    rating: number;
    comment: string;
    photo_url: string | null;
    created_at: Date;
  }[];
  avg_rating: number;
  review_count: number;
  related: {
    id: string;
    slug: string;
    name: string;
    short_description: string;
    icon: string;
    image_url: string;
    base_price_kobo: number | null;
    estimated_duration_min: number | null;
    custom_quote: boolean;
  }[];
};

export async function fetchServiceDetail(slug: string): Promise<ServiceDetailDTO | null> {
  if (!slug) return null;
  const cleaned = String(slug).toLowerCase().trim();

  // Try DB by slug.
  const dbRows = await db.select().from(schema.services).where(eq(schema.services.slug, cleaned)).limit(1);
  if (dbRows.length === 0) {
    // Seed fallback so old slugs (e.g. "roadside-assistance") still resolve.
    for (const cat of SERVICE_SEED) {
      const sub = cat.subservices.find((s) => s.slug === cleaned);
      if (sub) {
        return {
          source: "seed_fallback",
          id: cleaned,
          slug: cleaned,
          parent_slug: cat.slug,
          parent_name: cat.name,
          category: cat.slug,
          name: sub.name,
          short_description: sub.short_description ?? "",
          description: sub.description ?? "",
          icon: cat.icon ?? "",
          image_url: "",
          gallery_images: [],
          base_price_kobo: sub.base_price_kobo ?? null,
          min_price_kobo: sub.min_price_kobo ?? null,
          max_price_kobo: sub.max_price_kobo ?? null,
          weekly_price_kobo: sub.weekly_price_kobo ?? null,
          monthly_price_kobo: sub.monthly_price_kobo ?? null,
          custom_quote: sub.custom_quote ?? false,
          estimated_duration_min: sub.estimated_duration_min ?? null,
          features: sub.features ?? [],
          booking_fields: [],
          faqs: [],
          reviews: [],
          avg_rating: 0,
          review_count: 0,
          related: cat.subservices
            .filter((s) => s.slug !== cleaned)
            .slice(0, 4)
            .map((s) => ({
              id: s.slug, slug: s.slug, name: s.name,
              short_description: s.short_description ?? "",
              icon: cat.icon ?? "", image_url: "",
              base_price_kobo: s.base_price_kobo ?? null,
              estimated_duration_min: s.estimated_duration_min ?? null,
              custom_quote: s.custom_quote ?? false,
            })),
        };
      }
    }
    return null;
  }

  const row = dbRows[0];
  const [featuresRows, faqRows, reviewRows, parent, siblings] = await Promise.all([
    db.select().from(schema.serviceFeatures)
      .where(eq(schema.serviceFeatures.serviceSlug, row.slug))
      .orderBy(asc(schema.serviceFeatures.displayOrder), asc(schema.serviceFeatures.id)),
    db.select().from(schema.serviceFaqs)
      .where(eq(schema.serviceFaqs.serviceSlug, row.slug))
      .orderBy(asc(schema.serviceFaqs.displayOrder), asc(schema.serviceFaqs.id)),
    db.select().from(schema.serviceReviews)
      .where(and(eq(schema.serviceReviews.serviceSlug, row.slug), eq(schema.serviceReviews.approved, true)))
      .orderBy(asc(schema.serviceReviews.createdAt))
      .limit(20),
    row.parentSlug
      ? db.select().from(schema.services).where(eq(schema.services.slug, row.parentSlug)).limit(1)
      : Promise.resolve([] as typeof schema.services.$inferSelect[]),
    row.parentSlug
      ? db.select().from(schema.services)
          .where(eq(schema.services.parentSlug, row.parentSlug))
          .orderBy(asc(schema.services.position), asc(schema.services.id))
      : Promise.resolve([] as typeof schema.services.$inferSelect[]),
  ]);

  const total = reviewRows.length;
  const avg = total === 0 ? 0 : Math.round((reviewRows.reduce((s: number, r: typeof schema.serviceReviews.$inferSelect) => s + (r.rating || 0), 0) / total) * 10) / 10;

  return {
    source: "db",
    id: String(row.id),
    slug: row.slug,
    parent_slug: row.parentSlug || "",
    parent_name: parent[0]?.name ?? "",
    category: row.category,
    name: row.name,
    short_description: row.shortDescription,
    description: row.description,
    icon: row.icon,
    image_url: row.imageUrl,
    gallery_images: Array.isArray(row.galleryImages) ? row.galleryImages : [],
    base_price_kobo: row.basePriceKobo,
    min_price_kobo: row.marketLowKobo,
    max_price_kobo: row.marketHighKobo,
    weekly_price_kobo: row.weeklyPriceKobo,
    monthly_price_kobo: row.monthlyPriceKobo,
    custom_quote: row.customQuote,
    estimated_duration_min: row.etaMin,
    features: featuresRows.map((f: typeof schema.serviceFeatures.$inferSelect) => f.featureName),
    booking_fields: Array.isArray(row.bookingFields) ? row.bookingFields : [],
    faqs: faqRows.map((f: typeof schema.serviceFaqs.$inferSelect) => ({ id: f.id, question: f.question, answer: f.answer })),
    reviews: reviewRows.map((r: typeof schema.serviceReviews.$inferSelect) => ({
      id: r.id, name: r.customerName || "Verified customer",
      rating: r.rating, comment: r.comment,
      photo_url: r.photoUrl, created_at: r.createdAt,
    })),
    avg_rating: avg,
    review_count: total,
    related: (siblings as typeof schema.services.$inferSelect[])
      .filter((s) => s.slug !== row.slug && s.active)
      .slice(0, 4)
      .map((s) => ({
        id: String(s.id), slug: s.slug, name: s.name,
        short_description: s.shortDescription,
        icon: s.icon, image_url: s.imageUrl,
        base_price_kobo: s.basePriceKobo,
        estimated_duration_min: s.etaMin,
        custom_quote: s.customQuote,
      })),
  };
}

export function formatNaira(kobo: number | null | undefined): string {
  if (kobo == null) return "—";
  return `\u20A6${(kobo / 100).toLocaleString()}`;
}

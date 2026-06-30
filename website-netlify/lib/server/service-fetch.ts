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
  let dbRows: (typeof schema.services.$inferSelect)[] = [];
  try {
    dbRows = await db.select().from(schema.services).where(eq(schema.services.slug, cleaned)).limit(1);
  } catch (err) {
    console.warn("[fetchServiceDetail] DB unreachable, using seed:", (err as Error)?.message);
  }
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

/**
 * List of 6 top-level service categories (parent_slug IS NULL) — for the
 * homepage <Services/> grid and the /services index page.
 *
 * Computes a "starting_from_kobo" for each category by taking the cheapest
 * active sub-service base_price; falls back to null if all sub-services are
 * custom-quote-only.
 */
export type CategoryCardDTO = {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  description: string;
  icon: string;
  image_url: string;
  display_order: number;
  sub_count: number;
  starting_from_kobo: number | null;
};

export async function fetchCategoriesList(): Promise<CategoryCardDTO[]> {
  // 1 round-trip: load ALL active services, partition in code.
  // Wrapped in try/catch so a missing DB at build/prerender time (env vars
  // absent locally) doesn't blow up the homepage — we fall back to the seed.
  let rows: (typeof schema.services.$inferSelect)[] = [];
  try {
    rows = await db.select().from(schema.services)
      .where(eq(schema.services.active, true))
      .orderBy(asc(schema.services.position), asc(schema.services.id));
  } catch (err) {
    console.warn("[fetchCategoriesList] DB unreachable, using seed:", (err as Error)?.message);
    rows = [];
  }

  if (rows.length === 0) {
    // Seed fallback so a fresh deploy never shows an empty homepage.
    return SERVICE_SEED.map((s, i) => {
      const prices = (s.subservices || []).map((x) => x.base_price_kobo ?? null).filter((p): p is number => p != null);
      return {
        id: s.slug, slug: s.slug, name: s.name,
        short_description: s.short_description ?? "",
        description: s.description ?? "",
        icon: s.icon ?? "",
        // Use the seed's image_url so even DB-less local dev (or a fresh
        // pre-seed deploy) still renders category banners.
        image_url: s.image_url ?? "",
        display_order: i,
        sub_count: (s.subservices || []).length,
        starting_from_kobo: prices.length ? Math.min(...prices) : null,
      };
    });
  }

  type SvcRow = typeof schema.services.$inferSelect;
  const roots = rows.filter((r: SvcRow) => !r.parentSlug);
  const subsByParent = new Map<string, SvcRow[]>();
  for (const r of rows) {
    if (r.parentSlug) {
      if (!subsByParent.has(r.parentSlug)) subsByParent.set(r.parentSlug, []);
      subsByParent.get(r.parentSlug)!.push(r);
    }
  }

  return roots.map((r: SvcRow) => {
    const subs = subsByParent.get(r.slug) || [];
    const prices = subs
      .filter((s: SvcRow) => !s.customQuote && s.basePriceKobo != null)
      .map((s: SvcRow) => s.basePriceKobo as number);
    return {
      id: String(r.id),
      slug: r.slug,
      name: r.name,
      short_description: r.shortDescription,
      description: r.description,
      icon: r.icon,
      image_url: r.imageUrl,
      display_order: r.position,
      sub_count: subs.length,
      starting_from_kobo: prices.length ? Math.min(...prices) : null,
    };
  });
}

/**
 * Fetch a category (parent) + all its active sub-services. Used by the
 * category landing page rendered at /services/<category-slug>.
 *
 * Returns null if the slug doesn't match an active root category.
 */
export type CategoryPageDTO = {
  source: "db" | "seed_fallback";
  category: CategoryCardDTO;
  subservices: {
    id: string;
    slug: string;
    name: string;
    short_description: string;
    description: string;
    icon: string;
    image_url: string;
    base_price_kobo: number | null;
    min_price_kobo: number | null;
    max_price_kobo: number | null;
    estimated_duration_min: number | null;
    custom_quote: boolean;
    display_order: number;
  }[];
};

export async function fetchCategoryPage(slug: string): Promise<CategoryPageDTO | null> {
  if (!slug) return null;
  const cleaned = String(slug).toLowerCase().trim();

  let catRows: (typeof schema.services.$inferSelect)[] = [];
  try {
    catRows = await db.select().from(schema.services)
      .where(eq(schema.services.slug, cleaned)).limit(1);
  } catch (err) {
    console.warn("[fetchCategoryPage] DB unreachable, using seed:", (err as Error)?.message);
  }
  const cat = catRows[0];

  if (!cat || cat.parentSlug) {
    // Seed fallback for unknown slugs (or if it's a sub-service slug).
    const seedCat = SERVICE_SEED.find((s) => s.slug === cleaned);
    if (!seedCat) return null;
    return {
      source: "seed_fallback",
      category: {
        id: cleaned, slug: cleaned, name: seedCat.name,
        short_description: seedCat.short_description ?? "",
        description: seedCat.description ?? "",
        icon: seedCat.icon ?? "", image_url: seedCat.image_url ?? "", display_order: 0,
        sub_count: (seedCat.subservices || []).length,
        starting_from_kobo: (seedCat.subservices || [])
          .map((x) => x.base_price_kobo ?? null)
          .filter((p): p is number => p != null)
          .reduce<number | null>((a, b) => (a == null ? b : Math.min(a, b)), null),
      },
      subservices: (seedCat.subservices || []).map((sub, j) => ({
        id: sub.slug, slug: sub.slug, name: sub.name,
        short_description: sub.short_description ?? "",
        description: sub.description ?? "",
        // Subs without their own image fall back to the parent banner so
        // every card has something to show.
        icon: seedCat.icon ?? "", image_url: seedCat.image_url ?? "",
        base_price_kobo: sub.base_price_kobo ?? null,
        min_price_kobo: sub.min_price_kobo ?? null,
        max_price_kobo: sub.max_price_kobo ?? null,
        estimated_duration_min: sub.estimated_duration_min ?? null,
        custom_quote: sub.custom_quote ?? false,
        display_order: j,
      })),
    };
  }

  const subs = await db.select().from(schema.services)
    .where(and(eq(schema.services.parentSlug, cat.slug), eq(schema.services.active, true)))
    .orderBy(asc(schema.services.position), asc(schema.services.id));

  const prices = subs
    .filter((s: typeof schema.services.$inferSelect) => !s.customQuote && s.basePriceKobo != null)
    .map((s: typeof schema.services.$inferSelect) => s.basePriceKobo as number);

  return {
    source: "db",
    category: {
      id: String(cat.id), slug: cat.slug, name: cat.name,
      short_description: cat.shortDescription,
      description: cat.description,
      icon: cat.icon, image_url: cat.imageUrl,
      display_order: cat.position,
      sub_count: subs.length,
      starting_from_kobo: prices.length ? Math.min(...prices) : null,
    },
    subservices: subs.map((s: typeof schema.services.$inferSelect) => ({
      id: String(s.id), slug: s.slug, name: s.name,
      short_description: s.shortDescription,
      description: s.description,
      icon: s.icon,
      // Sub-services don't have their own image yet in the schema; inherit the
      // parent category banner so every card renders an image instead of an
      // empty rectangle. Once admin per-sub uploads land, this becomes:
      //   s.imageUrl || cat.imageUrl
      image_url: s.imageUrl || cat.imageUrl,
      base_price_kobo: s.basePriceKobo,
      min_price_kobo: s.marketLowKobo,
      max_price_kobo: s.marketHighKobo,
      estimated_duration_min: s.etaMin,
      custom_quote: s.customQuote,
      display_order: s.position,
    })),
  };
}

/**
 * Service detail page — A.2 (fully dynamic + SEO polish).
 *
 * Migrated from the previous hardcoded SERVICES-only implementation. The page
 * now SSR-fetches the live service row via /lib/server/service-fetch.ts (which
 * uses Drizzle directly, no HTTP hop), and falls back to the static seed if
 * the DB hasn't been migrated yet. So existing URLs like
 *   /services/roadside-assistance
 * keep working AND new dynamically-managed slugs like
 *   /services/tire-replacement
 * also render with the same shell.
 *
 * Sections:
 *   • Breadcrumbs (Home › Services › Category › Service)
 *   • Hero (name, description, ratings, ETA, CTAs)
 *   • Gallery (Cloudinary multi-image + lightbox)
 *   • Included features
 *   • FAQ accordion
 *   • Reviews + submit form
 *   • Related services from same category
 *
 * SEO:
 *   • generateMetadata() emits Open Graph + Twitter card.
 *   • Schema.org JSON-LD: Service, AggregateRating (when reviews exist),
 *     and BreadcrumbList — improves Google rich-result eligibility.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, Clock, Phone, ShieldCheck, ChevronRight, Star, Search } from "lucide-react";
import type { Metadata } from "next";
import { fetchServiceDetail, fetchCategoryPage, formatNaira, type ServiceDetailDTO, type CategoryPageDTO } from "@/lib/server/service-fetch";
import { SERVICES, isComingSoon } from "@/lib/services";
import ServiceGallery from "@/components/services/ServiceGallery";
import FaqAccordion from "@/components/services/FaqAccordion";
import ReviewsSection from "@/components/services/ReviewsSection";
import CategorySubGrid from "@/components/services/CategorySubGrid";

// Allow ISR — revalidate every 5 minutes so admin CMS edits propagate quickly.
export const revalidate = 300;
// We don't pre-generate any params; pages render on-demand and cache via ISR.
// This avoids build-time DB calls and tolerates a brand-new sub-service slug
// being added by an admin AFTER the last deploy.
export const dynamicParams = true;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://maxtonautoz.com";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  // Try category metadata first.
  const cat = await fetchCategoryPage(params.slug);
  if (cat && cat.category.slug === params.slug) {
    return {
      title: `${cat.category.name} | Maxton Autoz & Services`,
      description: cat.category.description || cat.category.short_description || `${cat.category.name} services in Lagos`,
      openGraph: {
        title: `${cat.category.name} | Maxton Autoz`,
        description: cat.category.short_description || cat.category.description,
        url: `${SITE_URL}/services/${cat.category.slug}`,
        type: "website",
        images: cat.category.image_url ? [{ url: cat.category.image_url }] : undefined,
      },
      twitter: { card: "summary_large_image" },
      alternates: { canonical: `${SITE_URL}/services/${cat.category.slug}` },
    };
  }

  const detail = await fetchServiceDetail(params.slug);
  if (!detail) {
    const legacy = SERVICES.find((s) => s.slug === params.slug);
    if (legacy) {
      return {
        title: `${legacy.name} | Maxton Autoz & Services`,
        description: legacy.long,
        openGraph: { title: `${legacy.name} | Maxton Autoz`, description: legacy.short },
      };
    }
    return { title: "Service not found | Maxton Autoz" };
  }
  return {
    title: `${detail.name} | Maxton Autoz & Services`,
    description: detail.description || detail.short_description || "",
    openGraph: {
      title: `${detail.name} | Maxton Autoz`,
      description: detail.short_description || detail.description,
      url: `${SITE_URL}/services/${detail.slug}`,
      type: "website",
      images: detail.image_url ? [{ url: detail.image_url }] : undefined,
    },
    twitter: { card: "summary_large_image" },
    alternates: { canonical: `${SITE_URL}/services/${detail.slug}` },
  };
}

export default async function ServiceDetail({ params }: { params: { slug: string } }) {
  // Coming-soon categories are visible in listings but never bookable.
  if (isComingSoon(params.slug)) {
    return (
      <main className="section">
        <div className="container-x max-w-2xl mx-auto text-center py-24">
          <span className="inline-block rounded-full bg-amber-400 text-navy px-4 py-1.5 text-[11px] font-black uppercase tracking-[0.16em]">Coming soon</span>
          <h1 className="h1 text-navy mt-6">This service isn&apos;t available yet.</h1>
          <p className="mt-4 text-ink-500">This service will be available in a future release. In the meantime, explore our other services.</p>
          <Link href="/services" className="btn-primary inline-flex items-center gap-2 mt-8">Browse services</Link>
        </div>
      </main>
    );
  }
  // First try the category lookup — if the slug matches a top-level category
  // (parent_slug IS NULL) we render the category landing page (banner +
  // sub-service grid + search). This enforces the navigation contract: parent
  // categories are NEVER directly bookable.
  const category = await fetchCategoryPage(params.slug);
  if (category && category.subservices.length >= 0 && category.category.slug === params.slug) {
    // Only treat as category if it actually came from the DB as a parent row,
    // OR the seed catalog matched a top-level slug. fetchCategoryPage already
    // filters by parent_slug=NULL on the DB path.
    return <CategoryLanding data={category} />;
  }

  const detail = await fetchServiceDetail(params.slug);

  if (!detail) {
    // Final fallback: render the LEGACY static page format so we never break
    // an existing URL while the DB is being migrated.
    const legacy = SERVICES.find((s) => s.slug === params.slug);
    if (!legacy) notFound();
    return <LegacyDetail slug={params.slug} />;
  }

  return (
    <>
      <SchemaJsonLd detail={detail} />

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="bg-navy/[0.02] border-b border-ink-100">
        <div className="container-page py-3">
          <ol className="flex items-center gap-1 text-[12px] text-ink-500 flex-wrap">
            <li><Link href="/" className="hover:text-navy font-semibold">Home</Link></li>
            <li><ChevronRight size={12} aria-hidden="true" /></li>
            <li><Link href="/#services" className="hover:text-navy font-semibold">Services</Link></li>
            {detail.parent_name ? (
              <>
                <li><ChevronRight size={12} aria-hidden="true" /></li>
                <li><span className="text-ink-500">{detail.parent_name}</span></li>
              </>
            ) : null}
            <li><ChevronRight size={12} aria-hidden="true" /></li>
            <li aria-current="page"><span className="text-navy font-extrabold">{detail.name}</span></li>
          </ol>
        </div>
      </nav>

      {/* Hero */}
      <section className="bg-navy text-white relative isolate overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(224,185,106,0.18),transparent_55%)]" />
        <div className="container-page py-14 md:py-20 relative">
          <div className="grid gap-10 lg:grid-cols-2 items-center">
            <div>
              <Link href="/#services" className="text-[12px] font-semibold text-white/70 hover:text-white inline-flex items-center gap-1">
                ← All services
              </Link>
              <span className="eyebrow-light mt-6 inline-block">• {detail.parent_name || "Service"}</span>
              <h1 className="h1 mt-2 text-white max-w-2xl">{detail.name}</h1>
              <p className="mt-4 text-white/75 max-w-2xl text-base md:text-lg">{detail.description || detail.short_description}</p>

              <div className="mt-7 flex flex-wrap items-center gap-5 text-white/70 text-sm">
                {detail.estimated_duration_min ? (
                  <span className="inline-flex items-center gap-1.5"><Clock size={14} className="text-gold" /> ~{detail.estimated_duration_min} min</span>
                ) : null}
                <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-gold" /> Insured & warranted</span>
                {detail.review_count > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Star size={14} className="fill-gold stroke-gold" />
                    <span className="font-bold text-white">{detail.avg_rating.toFixed(1)}</span>
                    <span>· {detail.review_count} reviews</span>
                  </span>
                ) : null}
                <span className="text-gold font-bold">
                  {detail.custom_quote
                    ? "Custom quote required"
                    : detail.base_price_kobo != null
                    ? `Starting at ${formatNaira(detail.base_price_kobo)}`
                    : ""}
                </span>
              </div>

              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Link href={`/book?service=${encodeURIComponent(detail.slug)}`} className="btn-light !py-4 !px-7">
                  Book this service <ArrowRight size={16} />
                </Link>
                <Link href={`/quote?service=${encodeURIComponent(detail.slug)}`} className="btn-outline-light !py-4 !px-7">
                  Get a quote
                </Link>
                <a href="tel:+2348109964986" className="btn-outline-light !py-4 !px-7">
                  <Phone size={16} /> Call dispatch
                </a>
              </div>
            </div>

            {/* Gallery */}
            {detail.image_url || detail.gallery_images.length > 0 ? (
              <div>
                <ServiceGallery
                  hero={detail.image_url || detail.gallery_images[0] || ""}
                  images={detail.gallery_images}
                  alt={detail.name}
                />
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* What's included */}
      {detail.features.length > 0 ? (
        <section className="section bg-white">
          <div className="container-page grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="eyebrow">• What's included</span>
              <h2 className="h2 mt-3 text-navy">Every job covered, end-to-end.</h2>
              <p className="mt-4 text-ink-500">Flat-rate quotes confirmed before dispatch — no surge, no surprises, full insurance coverage.</p>
            </div>
            <div className="lg:col-span-7">
              <ul className="card p-7 space-y-3">
                {detail.features.map((h) => (
                  <li key={h} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-navy text-white shrink-0"><Check size={14} /></span>
                    <span className="text-[15px] text-ink-700">{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      ) : null}

      {/* FAQs */}
      {detail.faqs.length > 0 ? (
        <section className="section bg-ink-50">
          <div className="container-page grid gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="eyebrow">• FAQs</span>
              <h2 className="h2 mt-3 text-navy">Questions, answered.</h2>
              <p className="mt-4 text-ink-500">If you can't find what you're looking for, our dispatch desk is open 24/7.</p>
            </div>
            <div className="lg:col-span-7">
              <FaqAccordion items={detail.faqs} />
            </div>
          </div>
        </section>
      ) : null}

      {/* Reviews */}
      <section className="section bg-white">
        <div className="container-page">
          <ReviewsSection
            slug={detail.slug}
            serviceName={detail.name}
            reviews={detail.reviews}
            avgRating={detail.avg_rating}
            reviewCount={detail.review_count}
          />
        </div>
      </section>

      {/* Related services */}
      {detail.related.length > 0 ? (
        <section className="section bg-ink-50">
          <div className="container-page">
            <h2 className="h2 text-navy">Other services you might need</h2>
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {detail.related.map((r) => (
                <Link key={r.slug} href={`/services/${r.slug}`} className="group card p-6 hover:shadow-cardLg transition">
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                      {/* Lucide icon names are stored in `icon` — fall back to a default. */}
                      <ArrowRight size={18} />
                    </div>
                    <ArrowUpRight size={16} className="text-ink-300 group-hover:text-navy" />
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-navy">{r.name}</h3>
                  <p className="mt-1.5 text-sm text-ink-500 line-clamp-2">{r.short_description}</p>
                  <div className="mt-4 pt-3 border-t border-ink-100 text-xs font-bold text-navy">
                    {r.custom_quote ? "Custom quote" : `From ${formatNaira(r.base_price_kobo)}`}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

/**
 * Schema.org JSON-LD — emits Service, AggregateRating (when reviewed), and
 * BreadcrumbList so Google can render rich snippets for this page.
 */
function SchemaJsonLd({ detail }: { detail: ServiceDetailDTO }) {
  const url = `${SITE_URL}/services/${detail.slug}`;
  const breadcrumbList = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Services", item: `${SITE_URL}/#services` },
      ...(detail.parent_name
        ? [{ "@type": "ListItem", position: 3, name: detail.parent_name, item: `${SITE_URL}/#services` }]
        : []),
      { "@type": "ListItem", position: detail.parent_name ? 4 : 3, name: detail.name, item: url },
    ],
  };

  const service: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Service",
    "@id": url,
    name: detail.name,
    description: detail.description || detail.short_description,
    serviceType: detail.parent_name || "Automotive Service",
    provider: {
      "@type": "AutomotiveBusiness",
      name: "Maxton Autoz & Services",
      url: SITE_URL,
      telephone: "+234 810 996 4986",
      areaServed: "Lagos, Nigeria",
    },
    areaServed: { "@type": "City", name: "Lagos" },
  };
  if (detail.base_price_kobo != null && !detail.custom_quote) {
    service.offers = {
      "@type": "Offer",
      priceCurrency: "NGN",
      price: (detail.base_price_kobo / 100).toString(),
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/book?service=${encodeURIComponent(detail.slug)}`,
    };
  }
  if (detail.review_count > 0) {
    service.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: detail.avg_rating,
      reviewCount: detail.review_count,
      bestRating: 5,
      worstRating: 1,
    };
  }
  if (detail.faqs.length > 0) {
    service.subjectOf = {
      "@type": "FAQPage",
      mainEntity: detail.faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: { "@type": "Answer", text: f.answer },
      })),
    };
  }

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(service) }}
      />
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbList) }}
      />
    </>
  );
}

/**
 * Category landing page — rendered when /services/[slug] resolves to a
 * top-level category (parent_slug IS NULL). Shows the category banner,
 * description, searchable sub-service grid, and a breadcrumb. The category
 * itself is intentionally NOT bookable — only the sub-services are.
 */
function CategoryLanding({ data }: { data: CategoryPageDTO }) {
  const c = data.category;
  const url = `${SITE_URL}/services/${c.slug}`;
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Services", item: `${SITE_URL}/services` },
      { "@type": "ListItem", position: 3, name: c.name, item: url },
    ],
  };
  const collectionJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `${c.name} services by Maxton Autoz`,
    itemListElement: data.subservices.slice(0, 20).map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `${SITE_URL}/services/${s.slug}`,
      name: s.name,
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }} />

      <nav aria-label="Breadcrumb" className="bg-navy/[0.02] border-b border-ink-100">
        <div className="container-page py-3">
          <ol className="flex items-center gap-1 text-[12px] text-ink-500 flex-wrap">
            <li><Link href="/" className="hover:text-navy font-semibold">Home</Link></li>
            <li><ChevronRight size={12} aria-hidden="true" /></li>
            <li><Link href="/services" className="hover:text-navy font-semibold">Services</Link></li>
            <li><ChevronRight size={12} aria-hidden="true" /></li>
            <li aria-current="page"><span className="text-navy font-extrabold">{c.name}</span></li>
          </ol>
        </div>
      </nav>

      {/* Banner */}
      <section className="bg-navy text-white relative isolate overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(224,185,106,0.18),transparent_55%)]" />
        {c.image_url ? (
          <div className="absolute inset-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.image_url} alt="" className="h-full w-full object-cover opacity-25" />
          </div>
        ) : null}
        <div className="container-page py-14 md:py-20 relative">
          <span className="eyebrow-light">• Category</span>
          <h1 className="h1 mt-2 text-white max-w-3xl">{c.name}</h1>
          <p className="mt-4 text-white/75 max-w-2xl text-base md:text-lg">{c.description || c.short_description}</p>
          <div className="mt-6 flex flex-wrap items-center gap-5 text-white/70 text-sm">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-gold" /> Insured & warranted</span>
            {c.starting_from_kobo != null ? (
              <span className="text-gold font-bold">Starting at {formatNaira(c.starting_from_kobo)}</span>
            ) : null}
            <span>{c.sub_count} service{c.sub_count === 1 ? "" : "s"} in this category</span>
          </div>
        </div>
      </section>

      {/* Sub-services grid */}
      <section className="section bg-ink-50">
        <div className="container-page">
          <CategorySubGrid subservices={data.subservices} categoryName={c.name} />
        </div>
      </section>
    </>
  );
}

/**
 * Last-resort renderer for slugs in /lib/services.ts but not yet in the DB.
 * Keeps the legacy markup so we never serve a broken page during migration.
 */
function LegacyDetail({ slug }: { slug: string }) {
  const s = SERVICES.find((x) => x.slug === slug)!;
  const Icon = s.icon;
  const related = SERVICES.filter((x) => x.slug !== s.slug).slice(0, 3);
  return (
    <>
      <section className="bg-navy text-white relative isolate overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(224,185,106,0.18),transparent_55%)]" />
        <div className="container-page py-16 md:py-24 relative">
          <Link href="/#services" className="text-[12px] font-semibold text-white/70 hover:text-white inline-flex items-center gap-1">
            ← All services
          </Link>
          <div className="mt-6 flex items-start gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gold text-navy">
              <Icon size={28} />
            </div>
            <div>
              <span className="eyebrow-light">• {s.badge || "Service"}</span>
              <h1 className="h1 mt-2 text-white max-w-3xl">{s.name}</h1>
              <p className="mt-4 text-white/75 max-w-2xl text-base md:text-lg">{s.long}</p>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-5 text-white/70 text-sm">
            <span className="inline-flex items-center gap-1.5"><Clock size={14} className="text-gold" /> {s.duration}</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-gold" /> Insured & warranted</span>
            <span className="text-gold font-bold">Starting at {s.startingAt}</span>
          </div>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link href={`/book?service=${s.slug}`} className="btn-light !py-4 !px-7">Book this service <ArrowRight size={16} /></Link>
            <Link href={`/quote?service=${s.slug}`} className="btn-outline-light !py-4 !px-7">Get a quote</Link>
            <a href="tel:+2348109964986" className="btn-outline-light !py-4 !px-7"><Phone size={16} /> Call dispatch</a>
          </div>
        </div>
      </section>
      <section className="section bg-white">
        <div className="container-page grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span className="eyebrow">• What's included</span>
            <h2 className="h2 mt-3 text-navy">Every job covered, end-to-end.</h2>
          </div>
          <div className="lg:col-span-7">
            <ul className="card p-7 space-y-3">
              {s.highlights.map((h) => (
                <li key={h} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-navy text-white shrink-0"><Check size={14} /></span>
                  <span className="text-[15px] text-ink-700">{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <section className="section bg-ink-50">
        <div className="container-page">
          <h2 className="h2 text-navy">Other services you might need</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {related.map((r) => {
              const RIcon = r.icon;
              return (
                <Link key={r.slug} href={`/services/${r.slug}`} className="group card p-6 hover:shadow-cardLg transition">
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white"><RIcon size={18} /></div>
                    <ArrowUpRight size={16} className="text-ink-300 group-hover:text-navy" />
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-navy">{r.name}</h3>
                  <p className="mt-1.5 text-sm text-ink-500 line-clamp-2">{r.short}</p>
                  <div className="mt-4 pt-3 border-t border-ink-100 text-xs font-bold text-navy">From {r.startingAt}</div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}

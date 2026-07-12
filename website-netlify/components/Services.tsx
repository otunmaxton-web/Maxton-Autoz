import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { fetchCategoriesList, formatNaira } from "@/lib/server/service-fetch";
import { isComingSoon } from "@/lib/services";
import * as Icons from "lucide-react";

// ISR — let admin CMS edits propagate within 5 min.
export const revalidate = 300;

/**
 * Resolve a lucide-react icon name (DB-stored as string e.g. "Wrench") to its
 * component. Falls back to ArrowRight if the icon name doesn't exist.
 */
function resolveIcon(name: string) {
  if (!name) return Icons.ArrowRight;
  const Lookup = Icons as unknown as Record<string, Icons.LucideIcon | undefined>;
  return Lookup[name] || Icons.ArrowRight;
}

/**
 * Homepage <Services/> grid — the 6 top-level service CATEGORIES (not the
 * 30+ sub-services). Tapping a card takes the customer to that category's
 * landing page where they can browse the sub-services.
 *
 * Category cards are NOT directly bookable per the navigation spec.
 */
export default async function Services() {
  const categories = await fetchCategoriesList();

  return (
    <section id="services" className="section bg-white">
      <div className="container-page">
        <div className="max-w-3xl">
          <span className="eyebrow">• Browse by category</span>
          <h2 className="h2 mt-3 text-navy">What can we help you with today?</h2>
          <p className="mt-4 text-ink-500 text-base md:text-lg max-w-2xl">
            Pick a category to see every job we cover. Transparent flat-rate pricing on every
            sub-service, fully insured dispatch, 24/7.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {categories.slice(0, 6).map((c) => {
            const Icon = resolveIcon(c.icon);
            const comingSoon = isComingSoon(c.slug);
            const CardInner = (
              <>
                {c.image_url ? (
                  <div className="relative h-44 w-full overflow-hidden">
                    <img
                      src={c.image_url}
                      alt=""
                      loading="lazy"
                      className={`h-full w-full object-cover transition-transform duration-300 ${comingSoon ? "grayscale-[40%]" : "group-hover:scale-105"}`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                    <div className="absolute top-4 left-4 flex h-11 w-11 items-center justify-center rounded-xl bg-white/95 text-navy shadow-card">
                      <Icon size={20} />
                    </div>
                    {comingSoon && (
                      <span className="absolute top-4 right-4 rounded-full bg-amber-400 text-navy px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em]">Coming soon</span>
                    )}
                  </div>
                ) : (
                  <div className="relative h-44 w-full bg-gradient-to-br from-navy to-navy/80">
                    <div className="absolute top-4 left-4 flex h-11 w-11 items-center justify-center rounded-xl bg-white text-navy shadow-card">
                      <Icon size={20} />
                    </div>
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_40%,rgba(224,185,106,0.25),transparent_60%)]" />
                    {comingSoon && (
                      <span className="absolute top-4 right-4 rounded-full bg-amber-400 text-navy px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em]">Coming soon</span>
                    )}
                  </div>
                )}

                <div className="flex flex-1 flex-col p-7">
                  <h3 className="h3 text-navy">{c.name}</h3>
                  <p className="mt-2.5 text-sm text-ink-500 leading-relaxed line-clamp-2 min-h-[2.5rem]">
                    {comingSoon ? "This service will be available in a future release." : c.short_description}
                  </p>
                  <div className="mt-auto pt-5 border-t border-ink-200 flex items-center justify-between">
                    <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink-500">
                      {comingSoon ? (
                        <span className="text-amber-600 font-black">Coming soon</span>
                      ) : c.starting_from_kobo != null ? (
                        <>From <span className="text-navy text-sm font-black tracking-normal normal-case">{formatNaira(c.starting_from_kobo)}</span></>
                      ) : (
                        <>Custom quote</>
                      )}
                      {!comingSoon && c.sub_count > 0 ? <span className="ml-2 font-semibold text-ink-400 normal-case tracking-normal">· {c.sub_count} service{c.sub_count === 1 ? "" : "s"}</span> : null}
                    </div>
                    {!comingSoon && (
                      <span className="inline-flex items-center gap-1 text-[12px] font-bold text-navy group-hover:gap-2 transition-all">
                        View services <ChevronRight size={14} />
                      </span>
                    )}
                  </div>
                </div>
              </>
            );
            if (comingSoon) {
              return (
                <div key={c.slug} className="relative flex flex-col rounded-2xl bg-ink-50 border border-transparent overflow-hidden opacity-90 cursor-not-allowed" aria-label={`${c.name} — coming soon`}>
                  {CardInner}
                </div>
              );
            }
            return (
              <Link
                key={c.slug}
                href={`/services/${c.slug}`}
                className="group relative flex flex-col rounded-2xl bg-ink-50 hover:bg-white border border-transparent hover:border-ink-200 hover:shadow-cardLg transition overflow-hidden"
                aria-label={`View ${c.name} services`}
              >
                {CardInner}
              </Link>
            );
          })}
        </div>

        <div className="mt-10 text-center">
          <Link href="/services" className="inline-flex items-center gap-2 text-sm font-bold text-navy hover:text-gold transition">
            See all categories <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </section>
  );
}

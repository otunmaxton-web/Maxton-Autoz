"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Search, Clock, ChevronRight } from "lucide-react";

type Sub = {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  image_url: string;
  base_price_kobo: number | null;
  estimated_duration_min: number | null;
  custom_quote: boolean;
};

function formatNaira(kobo: number | null | undefined): string {
  if (kobo == null) return "—";
  return `\u20A6${(kobo / 100).toLocaleString()}`;
}

/**
 * Searchable, filterable grid of sub-services for the category landing page.
 * Client component so the search input is reactive without a round-trip.
 *
 * Only sub-services are Book-able (renders a Book Now CTA on each card).
 * The parent category itself is intentionally NOT bookable.
 */
export default function CategorySubGrid({ subservices, categoryName }: { subservices: Sub[]; categoryName: string }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return subservices;
    return subservices.filter(
      (s) => s.name.toLowerCase().includes(q) || s.short_description.toLowerCase().includes(q),
    );
  }, [subservices, query]);

  return (
    <div data-testid="category-sub-grid">
      {/* Search */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={`Search ${categoryName} services…`}
          aria-label={`Search ${categoryName} services`}
          className="w-full rounded-full bg-white border border-ink-200 pl-10 pr-4 py-2.5 text-sm focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/20"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="mt-12 card p-10 text-center">
          <h3 className="text-base font-extrabold text-navy">No matches</h3>
          <p className="mt-2 text-sm text-ink-500">Try a different keyword or clear the search.</p>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <article key={s.slug} className="group flex flex-col overflow-hidden card hover:shadow-cardLg transition">
              {s.image_url ? (
                <div className="relative h-40 w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={s.image_url}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
                </div>
              ) : (
                <div className="relative h-40 w-full bg-gradient-to-br from-navy to-navy/80">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_40%,rgba(224,185,106,0.25),transparent_60%)]" />
                </div>
              )}
              <div className="flex flex-1 flex-col p-6">
                <h3 className="text-base font-extrabold text-navy">{s.name}</h3>
                <p className="mt-2 text-sm text-ink-500 leading-relaxed line-clamp-3 min-h-[3.75rem]">
                  {s.short_description}
                </p>
                <div className="mt-4 flex items-center justify-between text-[12px]">
                  <span className="font-extrabold text-navy">
                    {s.custom_quote ? "Custom quote" : `From ${formatNaira(s.base_price_kobo)}`}
                  </span>
                  {s.estimated_duration_min ? (
                    <span className="inline-flex items-center gap-1 text-ink-500">
                      <Clock size={12} /> ~{s.estimated_duration_min} min
                    </span>
                  ) : null}
                </div>
                <div className="mt-5 pt-4 border-t border-ink-100 flex items-center gap-3">
                  <Link
                    href={`/services/${s.slug}`}
                    className="text-[12px] font-bold text-navy hover:text-gold inline-flex items-center gap-1"
                    aria-label={`View ${s.name} details`}
                  >
                    View details <ChevronRight size={12} />
                  </Link>
                  <Link
                    href={`/book?service=${encodeURIComponent(s.slug)}`}
                    className="ml-auto rounded-full bg-navy text-white px-4 py-2 text-[12px] font-bold hover:bg-navy/90 transition"
                    aria-label={`Book ${s.name}`}
                  >
                    Book Now
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

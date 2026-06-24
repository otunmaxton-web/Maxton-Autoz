"use client";
import dynamic from "next/dynamic";
import { MapPin } from "lucide-react";

const CoverageMapClient = dynamic(() => import("@/components/CoverageMap"), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 grid place-items-center bg-ink-100">
      <div className="flex items-center gap-2 text-sm font-bold text-navy/70">
        <MapPin size={16} className="text-navy" /> Loading coverage map…
      </div>
    </div>
  ),
});

const CITIES = [
  { name: "Lagos", status: "Live", note: "Island & mainland · 24/7 dispatch" },
  { name: "Abuja", status: "Q2 2026", note: "Joining the network this quarter" },
  { name: "Port Harcourt", status: "Q3 2026", note: "Verified pros onboarding" },
  { name: "Ibadan", status: "Coming", note: "Provider waitlist open" },
  { name: "Kano", status: "Coming", note: "Pilot partners signing" },
  { name: "Benin City", status: "Coming", note: "Expansion roadmap" },
];

export default function Coverage() {
  return (
    <section id="coverage" className="section bg-ink-50">
      <div className="container-page">
        <div className="grid gap-10 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5">
            <span className="eyebrow">• Coverage</span>
            <h2 className="h2 mt-3 text-navy">Built in Lagos. Engineered for Nigeria.</h2>
            <p className="mt-4 text-ink-500 text-base md:text-lg">
              We started where the chaos is hardest — Lagos. Now we&rsquo;re scaling responsibly, city-by-city, with verified pros on the ground in every market we serve.
            </p>

            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {CITIES.map((c) => (
                <li key={c.name} className="card p-4 flex items-center gap-3">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      c.status === "Live" ? "bg-emerald-50 text-emerald-700" : "bg-navy/5 text-navy/70"
                    }`}
                  >
                    <MapPin size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-navy truncate">{c.name}</span>
                      <span
                        className={`shrink-0 text-[10px] font-black uppercase tracking-[0.14em] px-1.5 py-0.5 rounded-full ${
                          c.status === "Live" ? "bg-emerald-100 text-emerald-700" : "bg-ink-100 text-ink-500"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-500 truncate">{c.note}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-xs text-ink-500">
              Want Maxton in your city? <a href="/contact" className="font-bold text-navy underline">Tell us where</a>.
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-3xl border border-ink-200 bg-white aspect-[5/4] md:aspect-[4/3] shadow-card">
              <CoverageMapClient />
              {/* Legend */}
              <div className="absolute right-3 top-3 z-[400] rounded-xl bg-white/95 backdrop-blur px-3 py-2 shadow-card text-[11px]">
                <div className="flex items-center gap-2 font-bold text-navy">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-navy" />
                  Live now
                </div>
                <div className="mt-1 flex items-center gap-2 font-bold text-ink-500">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-gold ring-2 ring-navy" />
                  Coming soon
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

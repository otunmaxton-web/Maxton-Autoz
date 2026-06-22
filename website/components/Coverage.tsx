import Image from "next/image";
import { MapPin } from "lucide-react";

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
        <div className="grid gap-12 lg:grid-cols-12 items-center">
          <div className="lg:col-span-5">
            <span className="eyebrow">• Coverage</span>
            <h2 className="h2 mt-3 text-navy">Built in Lagos. Engineered for Nigeria.</h2>
            <p className="mt-4 text-ink-500 text-base md:text-lg">
              We started where the chaos is hardest — Lagos. Now we&rsquo;re scaling responsibly, city-by-city, with verified pros on the ground in every market we serve.
            </p>
            <div className="mt-8 overflow-hidden rounded-3xl border border-ink-200 aspect-[16/10] relative">
              <Image
                src="https://images.unsplash.com/photo-1618828665347-d870c38c95c7?auto=format&fit=crop&w=1200&q=80"
                alt="Lagos skyline"
                fill
                className="object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7">
            <ul className="grid gap-3 sm:grid-cols-2">
              {CITIES.map((c) => (
                <li key={c.name} className="card p-5 flex items-center gap-4">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                      c.status === "Live" ? "bg-emerald-50 text-emerald-700" : "bg-navy/5 text-navy/70"
                    }`}
                  >
                    <MapPin size={18} />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold text-navy">{c.name}</span>
                      <span
                        className={`text-[10px] font-black uppercase tracking-[0.16em] px-2 py-0.5 rounded-full ${
                          c.status === "Live"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-ink-100 text-ink-500"
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-ink-500">{c.note}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-xs text-ink-500">
              Want Maxton in your city? <a href="/contact" className="font-bold text-navy underline">Tell us where</a>.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

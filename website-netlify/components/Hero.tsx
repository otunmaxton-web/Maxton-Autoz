"use client";
import Link from "next/link";
import Image from "next/image";
import { useState } from "react";
import { MapPin, Navigation, ArrowRight, Phone, ShieldCheck, Star, Clock, ChevronDown, Briefcase } from "lucide-react";

const SERVICES_OPTIONS = [
  { id: "tow_light", label: "Light-duty towing", eta: "~25 min" },
  { id: "mechanic", label: "Mobile mechanic", eta: "~35 min" },
  { id: "battery_boost", label: "Battery boost", eta: "~15 min" },
  { id: "tire_change", label: "Tire change", eta: "~20 min" },
  { id: "lockout", label: "Lockout assistance", eta: "~20 min" },
  { id: "car_rental", label: "Premium car rental", eta: "Same day" },
];

// Custom branded MAXTON AUTOZ hero photo — Nigerian technician + branded service van.
const HERO_BG = "/maxton/hero.png";

export default function Hero() {
  const [pickup, setPickup] = useState("");
  const [service, setService] = useState(SERVICES_OPTIONS[0]);
  const [open, setOpen] = useState(false);

  return (
    <section className="relative overflow-hidden bg-navy text-white">
      {/* Full-bleed photo background */}
      <div className="absolute inset-0 -z-0">
        <Image
          src={HERO_BG}
          alt="Nigerian mechanics assisting a customer with their vehicle"
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        {/* Layered overlays: dark navy + radial highlight + bottom fade */}
        <div className="absolute inset-0 bg-navy/85" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,rgba(224,185,106,0.18),transparent_55%)]" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-navy via-navy/70 to-transparent" />
      </div>

      <div className="container-page relative pt-12 md:pt-20 pb-20 md:pb-28">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12 items-start">
          {/* LEFT: copy */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 backdrop-blur px-3 py-1.5">
              <MapPin size={13} className="text-gold" />
              <span className="text-[12px] font-semibold text-white">Lagos, NG</span>
              <span className="text-[11px] text-white/50">·</span>
              <Link href="/#coverage" className="text-[12px] font-semibold text-white/70 underline underline-offset-2 hover:text-white">
                Change city
              </Link>
            </div>

            <h1 className="mt-6 font-display text-5xl md:text-6xl lg:text-[72px] font-black tracking-[-0.035em] leading-[0.98] text-white">
              Your one-stop
              <br />
              <span className="text-gold">auto solution.</span>
            </h1>

            <p className="mt-6 text-white/80 text-base md:text-lg max-w-lg">
              Nigeria&rsquo;s most trusted mobile auto care platform. Roadside assistance, repairs, inspections, detailing and fleet maintenance &mdash; book, quote, and pay online.
            </p>

            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/book" className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gold px-6 py-3.5 text-[14px] font-bold text-navy hover:opacity-90 transition">
                Book service <ArrowRight size={14} />
              </Link>
              <Link href="/quote" className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-6 py-3.5 text-[14px] font-bold text-navy hover:bg-white/90 transition">
                Get quote
              </Link>
              <a href="tel:+2348109964986" className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 backdrop-blur px-6 py-3.5 text-[14px] font-bold text-white hover:bg-white/15 transition">
                <Phone size={14} /> 24/7 Emergency
              </a>
            </div>

            {/* Become a Pro secondary CTA — surfaces recruitment funnel at the top of the site */}
            <div className="mt-4">
              <Link
                href="/become-a-pro"
                className="inline-flex items-center gap-1.5 rounded-full border border-gold/60 bg-gold/15 px-4 py-2 text-[12.5px] font-bold text-gold hover:bg-gold/25 transition"
              >
                <Briefcase size={12} /> Become a Pro &mdash; earn with Maxton <ArrowRight size={11} />
              </Link>
            </div>

            {/* Trust strip */}
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
              {[
                { Icon: ShieldCheck, label: "Verified Nigerian pros" },
                { Icon: Star, label: "4.9 ★ rated" },
                { Icon: Navigation, label: "Live dispatch tracking" },
                { Icon: Phone, label: "24/7 hotline" },
              ].map(({ Icon, label }) => (
                <div key={label} className="flex items-center gap-1.5 text-white/75">
                  <Icon size={15} className="text-gold" />
                  <span className="text-[12px] font-semibold">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: floating booking widget over photo */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white text-navy p-5 md:p-6 shadow-cardLg">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-ink-50 px-3.5 py-2 border border-ink-200">
                <span className="pulse-dot" />
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-navy">Dispatch now</span>
              </div>

              <div className="mt-4 rounded-2xl bg-ink-50 border border-ink-200 px-4 py-3.5 flex items-center gap-3 focus-within:border-navy transition">
                <div className="h-2 w-2 rounded-full bg-navy" />
                <input
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  placeholder="Pickup location in Lagos"
                  className="flex-1 bg-transparent outline-none text-[15px] font-semibold text-navy placeholder:text-ink-500"
                />
                <Navigation size={16} className="text-ink-500" />
              </div>

              <div className="mt-2 relative">
                <button
                  type="button"
                  onClick={() => setOpen((o) => !o)}
                  className="w-full rounded-2xl bg-ink-50 border border-ink-200 px-4 py-3.5 flex items-center gap-3 text-left hover:border-navy transition"
                >
                  <div className="h-2 w-2 rounded-sm bg-navy" />
                  <div className="flex-1">
                    <div className="text-[15px] font-semibold text-navy">{service.label}</div>
                  </div>
                  <div className="text-[11px] font-bold text-ink-500">{service.eta}</div>
                  <ChevronDown size={16} className={`text-ink-500 transition ${open ? "rotate-180" : ""}`} />
                </button>
                {open && (
                  <ul className="absolute z-30 left-0 right-0 mt-2 rounded-2xl bg-white border border-ink-200 shadow-cardLg overflow-hidden">
                    {SERVICES_OPTIONS.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => { setService(s); setOpen(false); }}
                          className={`flex w-full items-center justify-between px-4 py-3 text-left hover:bg-ink-50 transition ${
                            s.id === service.id ? "bg-ink-50" : ""
                          }`}
                        >
                          <span className="text-[14px] font-semibold text-navy">{s.label}</span>
                          <span className="text-[11px] font-bold text-ink-500">{s.eta}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <Link
                href={`/book?service=${encodeURIComponent(service.id)}&location=${encodeURIComponent(pickup)}`}
                className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-navy px-6 py-3.5 text-[14px] font-bold text-white transition hover:bg-navy-deep"
              >
                Continue to booking <ArrowRight size={14} />
              </Link>

              <div className="mt-4 flex items-center gap-2 text-[11px] text-ink-500">
                <Clock size={12} /> Avg response in Lagos: <span className="font-bold text-navy">22 min</span>
              </div>
            </div>

            {/* Floating mini-stat card under widget */}
            <div className="mt-4 hidden md:flex items-center gap-3 rounded-2xl bg-white/10 backdrop-blur border border-white/15 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold text-navy"><ShieldCheck size={18} /></div>
              <div className="text-white">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/60">Backed by</div>
                <div className="text-sm font-extrabold">12,000+ Nigerian customers served</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

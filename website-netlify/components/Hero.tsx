"use client";
import Link from "next/link";
import { useState } from "react";
import { MapPin, Navigation, ArrowRight, Phone, ShieldCheck, Star, Clock, ChevronDown } from "lucide-react";

const SERVICES_OPTIONS = [
  { id: "tow_light", label: "Light-duty towing", eta: "~25 min" },
  { id: "mechanic", label: "Mobile mechanic", eta: "~35 min" },
  { id: "battery_boost", label: "Battery boost", eta: "~15 min" },
  { id: "tire_change", label: "Tire change", eta: "~20 min" },
  { id: "lockout", label: "Lockout assistance", eta: "~20 min" },
  { id: "car_rental", label: "Premium car rental", eta: "Same day" },
];

export default function Hero() {
  const [pickup, setPickup] = useState("");
  const [service, setService] = useState(SERVICES_OPTIONS[0]);
  const [open, setOpen] = useState(false);

  return (
    <section className="relative overflow-hidden bg-white">
      {/* subtle backdrop tint behind illustration */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-br from-white via-white to-navy-soft/40" />

      <div className="container-page pt-10 md:pt-16 pb-16 md:pb-20">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-12 items-start">
          {/* LEFT: copy + form (Uber-style) */}
          <div className="lg:col-span-6 xl:col-span-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-ink-200 bg-white px-3 py-1.5">
              <MapPin size={13} className="text-navy" />
              <span className="text-[12px] font-semibold text-navy">Lagos, NG</span>
              <span className="text-[11px] text-ink-500">·</span>
              <Link href="/#coverage" className="text-[12px] font-semibold text-ink-500 underline underline-offset-2 hover:text-navy">
                Change city
              </Link>
            </div>

            <h1 className="mt-6 font-display text-5xl md:text-6xl lg:text-[68px] font-black tracking-[-0.035em] leading-[0.98] text-navy">
              Your one-stop
              <br />
              <span className="text-gold">auto solution.</span>
            </h1>

            <p className="mt-6 text-ink-500 text-base md:text-lg max-w-lg">
              Roadside assistance, auto repairs, vehicle inspections, diagnostics, detailing, fleet maintenance and more — book, quote, and pay online.
            </p>

            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="/book" className="inline-flex items-center justify-center gap-1.5 rounded-full bg-navy px-6 py-3.5 text-[14px] font-bold text-white hover:bg-navy-deep transition">Book service</Link>
              <Link href="/quote" className="inline-flex items-center justify-center gap-1.5 rounded-full bg-gold px-6 py-3.5 text-[14px] font-bold text-navy hover:opacity-90 transition">Get quote</Link>
              <a href="tel:+2348109964986" className="inline-flex items-center justify-center gap-1.5 rounded-full border border-ink-200 bg-white px-6 py-3.5 text-[14px] font-bold text-navy hover:bg-ink-50 transition">
                <Phone size={14} /> Emergency
              </a>
            </div>

            {/* Booking form (Uber-style) */}
            <div className="mt-9 max-w-md">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-ink-50 px-3.5 py-2 border border-ink-200">
                <Clock size={14} className="text-navy" />
                <span className="text-[13px] font-bold text-navy">Dispatch now</span>
                <ChevronDown size={14} className="text-ink-500" />
              </div>

              {/* Pickup */}
              <div className="mt-3 rounded-2xl bg-ink-50 border border-ink-200 px-4 py-3.5 flex items-center gap-3 focus-within:border-navy transition">
                <div className="h-2 w-2 rounded-full bg-navy" />
                <input
                  value={pickup}
                  onChange={(e) => setPickup(e.target.value)}
                  placeholder="Pickup location"
                  className="flex-1 bg-transparent outline-none text-[15px] font-semibold text-navy placeholder:text-ink-500"
                />
                <Navigation size={16} className="text-ink-500" />
              </div>

              {/* Service select */}
              <div className="mt-2 relative">
                <button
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

              <div className="mt-4 flex items-center gap-5">
                <Link
                  href={`/#download`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-navy px-6 py-3.5 text-[14px] font-bold text-white transition hover:bg-navy-deep active:scale-[0.98]"
                >
                  See prices
                </Link>
                <Link href="/#download" className="text-[13px] font-semibold text-navy underline underline-offset-4">
                  Log in to see your recent activity
                </Link>
              </div>
            </div>

            {/* Trust strip */}
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
              {[
                { Icon: ShieldCheck, label: "Verified pros" },
                { Icon: Star, label: "4.9 ★ rated" },
                { Icon: Navigation, label: "Live tracking" },
                { Icon: Phone, label: "24/7 dispatch" },
              ].map(({ Icon, label }) => (
                <div key={label} className="flex items-center gap-1.5 text-ink-500">
                  <Icon size={15} className="text-navy" />
                  <span className="text-[12px] font-semibold">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: illustration card (Uber-style bright visual) */}
          <div className="lg:col-span-6 xl:col-span-7">
            <HeroVisual />
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroVisual() {
  return (
    <div className="relative w-full aspect-[5/4] md:aspect-[4/3] max-w-2xl mx-auto rounded-[2rem] overflow-hidden bg-gradient-to-br from-navy via-navy to-navy-deep shadow-cardLg">
      {/* Decorative radial glow */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18),transparent_55%)]" />
      <div className="absolute -right-20 -bottom-20 h-72 w-72 rounded-full bg-gold/15 blur-3xl" />

      {/* "Maxton dispatch" badge */}
      <div className="absolute left-6 top-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 backdrop-blur px-3 py-1.5">
        <span className="pulse-dot" />
        <span className="ml-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white">
          Live dispatch
        </span>
      </div>

      {/* Stylized SVG illustration: city + tow truck */}
      <svg viewBox="0 0 600 480" className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        {/* sky stars */}
        {Array.from({ length: 18 }).map((_, i) => (
          <circle key={i} cx={(i * 37) % 600} cy={(i * 23) % 220} r={i % 3 === 0 ? 1.5 : 1} fill="white" opacity={0.5} />
        ))}
        {/* Moon */}
        <circle cx="490" cy="100" r="34" fill="#E0B96A" opacity="0.4" />
        <circle cx="490" cy="100" r="22" fill="#E0B96A" opacity="0.9" />

        {/* Buildings silhouette */}
        <g fill="#0d2240" opacity="0.85">
          <rect x="40" y="180" width="50" height="160" />
          <rect x="100" y="140" width="60" height="200" />
          <rect x="170" y="200" width="40" height="140" />
          <rect x="220" y="160" width="70" height="180" />
          <rect x="300" y="120" width="55" height="220" />
          <rect x="365" y="170" width="45" height="170" />
          <rect x="420" y="200" width="40" height="140" />
          <rect x="470" y="160" width="70" height="180" />
        </g>
        {/* Building windows */}
        <g fill="#E0B96A" opacity="0.75">
          {[0, 1, 2, 3, 4].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`${r}-${c}`} x={108 + c * 18} y={155 + r * 32} width="6" height="10" />
            )),
          )}
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`b-${r}-${c}`} x={308 + c * 16} y={135 + r * 35} width="6" height="10" />
            )),
          )}
          {[0, 1, 2, 3].map((r) =>
            [0, 1, 2].map((c) => (
              <rect key={`c-${r}-${c}`} x={478 + c * 20} y={175 + r * 32} width="6" height="10" />
            )),
          )}
        </g>

        {/* Road */}
        <rect x="0" y="340" width="600" height="120" fill="#061A30" />
        {/* Lane dashes */}
        <g stroke="#E0B96A" strokeWidth="3" strokeDasharray="20 16" opacity="0.5">
          <line x1="0" y1="400" x2="600" y2="400" />
        </g>

        {/* Tow truck */}
        <g transform="translate(180,275)">
          {/* Cab */}
          <rect x="20" y="20" width="68" height="44" rx="6" fill="#FFFFFF" />
          <rect x="32" y="28" width="48" height="22" rx="2" fill="#0A2540" />
          <circle cx="20" cy="20" r="3" fill="#0A2540" />
          {/* Bed */}
          <rect x="88" y="14" width="120" height="50" rx="4" fill="#0A2540" stroke="#FFFFFF" strokeWidth="2" />
          <rect x="100" y="22" width="100" height="34" rx="2" fill="#E0B96A" opacity="0.85" />
          {/* MAXTON label */}
          <text x="115" y="44" fontFamily="system-ui" fontSize="14" fontWeight="900" fill="#0A2540">MAXTON</text>
          {/* Wheels */}
          <circle cx="42" cy="68" r="11" fill="#0A2540" stroke="#FFFFFF" strokeWidth="3" />
          <circle cx="42" cy="68" r="4" fill="#FFFFFF" />
          <circle cx="170" cy="68" r="11" fill="#0A2540" stroke="#FFFFFF" strokeWidth="3" />
          <circle cx="170" cy="68" r="4" fill="#FFFFFF" />
          {/* Roof light */}
          <rect x="36" y="14" width="32" height="6" rx="2" fill="#D03A2D" />
        </g>

        {/* ETA pin */}
        <g transform="translate(450,310)">
          <path d="M0,0 a18,18 0 1,0 36,0 a18,18 0 1,0 -36,0z" fill="#FFFFFF" />
          <circle cx="18" cy="18" r="14" fill="#0A2540" />
          <circle cx="18" cy="14" r="5" fill="#FFFFFF" />
          <path d="M18 28 L24 36 L12 36 Z" fill="#FFFFFF" />
        </g>
      </svg>

      {/* "Schedule ahead" floating card (Uber-style) */}
      <div className="absolute right-5 bottom-5 left-5 md:left-auto md:right-6 md:bottom-6 inline-flex items-center justify-between gap-4 rounded-2xl bg-white/95 px-4 py-3 backdrop-blur shadow-cardLg max-w-sm">
        <div className="leading-tight">
          <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-500">Need it tomorrow?</div>
          <div className="text-[14px] font-extrabold text-navy">Schedule a service</div>
        </div>
        <Link href="/#services" className="inline-flex items-center gap-1.5 rounded-full bg-navy px-3.5 py-2 text-[12px] font-bold text-white">
          Schedule
          <ArrowRight size={12} />
        </Link>
      </div>
    </div>
  );
}

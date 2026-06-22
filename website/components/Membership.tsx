import Link from "next/link";
import { Check, Crown, ArrowRight } from "lucide-react";

const PLANS = [
  {
    name: "Free",
    price: "₦0",
    cadence: "forever",
    desc: "Pay-per-rescue. Perfect for occasional drivers.",
    features: ["On-demand booking", "Live tracking", "Standard ETA queue", "In-app receipts"],
    cta: "Start free",
    href: "/#download",
  },
  {
    name: "Premium",
    price: "₦4,999",
    cadence: "/month",
    desc: "Unlimited rescues, priority dispatch, 20% off services.",
    features: [
      "Unlimited towing & mechanic call-outs",
      "Priority dispatch — front of the queue",
      "20% off all add-on services",
      "24/7 white-glove concierge",
      "Free monthly diagnostic",
      "Free family member coverage",
    ],
    cta: "Go Premium",
    href: "/#download",
    featured: true,
  },
  {
    name: "Fleet",
    price: "Custom",
    cadence: "",
    desc: "For dealerships, logistics and corporate fleets.",
    features: [
      "Dedicated account manager",
      "Bulk vehicle onboarding",
      "Volume pricing",
      "Monthly fleet health reports",
      "Custom SLA",
    ],
    cta: "Talk to sales",
    href: "/contact",
  },
];

export default function Membership() {
  return (
    <section id="membership" className="section bg-white">
      <div className="container-page">
        <div className="text-center max-w-2xl mx-auto">
          <span className="eyebrow">• Membership</span>
          <h2 className="h2 mt-3 text-navy">Pricing that respects the customer.</h2>
          <p className="mt-4 text-ink-500 text-base md:text-lg">
            Pay-as-you-go forever, or unlock Premium and stop worrying about emergencies.
          </p>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {PLANS.map((p) => (
            <div
              key={p.name}
              className={`relative flex flex-col rounded-3xl p-8 transition ${
                p.featured
                  ? "bg-navy text-white shadow-cardLg"
                  : "card"
              }`}
            >
              {p.featured && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-white px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-navy shadow-card">
                  ★ Most popular
                </div>
              )}
              {p.featured && (
                <Crown className="absolute right-6 top-6 text-white/30" size={28} />
              )}
              <div className={`text-[11px] font-black uppercase tracking-[0.18em] ${p.featured ? "text-white/60" : "text-ink-500"}`}>
                {p.name}
              </div>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className={`font-display text-4xl md:text-5xl font-black tracking-[-0.02em] ${p.featured ? "text-white" : "text-navy"}`}>
                  {p.price}
                </span>
                {p.cadence && (
                  <span className={`text-sm font-semibold ${p.featured ? "text-white/60" : "text-ink-500"}`}>
                    {p.cadence}
                  </span>
                )}
              </div>
              <p className={`mt-3 text-sm ${p.featured ? "text-white/75" : "text-ink-500"}`}>
                {p.desc}
              </p>

              <ul className="mt-7 space-y-3 flex-1">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <Check
                      size={16}
                      className={`mt-0.5 shrink-0 ${p.featured ? "text-white" : "text-navy"}`}
                    />
                    <span className={p.featured ? "text-white/90" : "text-ink-700"}>{f}</span>
                  </li>
                ))}
              </ul>

              <Link
                href={p.href}
                className={`mt-8 ${p.featured ? "btn-light w-full" : "btn-primary w-full"}`}
              >
                {p.cta}
                <ArrowRight size={16} />
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

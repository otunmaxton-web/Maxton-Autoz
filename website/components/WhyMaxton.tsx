import { ShieldCheck, Clock, Wallet, ScanFace, BellRing, BadgeCheck } from "lucide-react";

const REASONS = [
  { Icon: Clock, title: "24/7 dispatch", desc: "Always on. Always nearby. Every hour, every holiday." },
  { Icon: ScanFace, title: "Verified pros only", desc: "NIN, driver&rsquo;s license, insurance and vehicle registration — verified before activation." },
  { Icon: ShieldCheck, title: "Insured payouts", desc: "Every trip is covered. Customers and pros are both protected against loss or damage." },
  { Icon: BellRing, title: "Real-time tracking", desc: "See your provider approach on the map. ETA updates and arrival alerts included." },
  { Icon: Wallet, title: "Flat, transparent pricing", desc: "No surge. No surprises. Quotes confirmed before dispatch — always." },
  { Icon: BadgeCheck, title: "Built for Nigeria", desc: "Native NGN pricing, local payment rails, plate formats and infrastructure realities." },
];

export default function WhyMaxton() {
  return (
    <section className="section bg-ink-50">
      <div className="container-page">
        <div className="max-w-2xl">
          <span className="eyebrow">• Why Maxton</span>
          <h2 className="h2 mt-3 text-navy">The standard for Nigerian roads.</h2>
          <p className="mt-4 text-ink-500 text-base md:text-lg">
            We built Maxton with the discipline of a banking app and the urgency of an emergency service.
          </p>
        </div>

        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {REASONS.map(({ Icon, title, desc }) => (
            <div key={title} className="card p-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                <Icon size={18} />
              </div>
              <h3 className="mt-5 text-lg font-extrabold text-navy">{title}</h3>
              <p className="mt-2 text-sm text-ink-500 leading-relaxed" dangerouslySetInnerHTML={{ __html: desc }} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

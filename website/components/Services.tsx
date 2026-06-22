import { Car, Wrench, BatteryCharging, Disc3, KeyRound, CarTaxiFront, ArrowUpRight } from "lucide-react";

const SERVICES = [
  {
    Icon: Car,
    name: "Light-duty towing",
    desc: "Sedans, SUVs and crossovers — flatbed or hook-and-chain. Insured chain-of-custody from pickup to drop-off.",
    price: "From ₦18,000",
    eta: "~25 min",
    badge: "MOST BOOKED",
  },
  {
    Icon: Wrench,
    name: "Mobile mechanic",
    desc: "Certified mechanic at your location — diagnostics, repairs, fluid top-ups, electrical checks and beyond.",
    price: "From ₦20,000",
    eta: "~35 min",
  },
  {
    Icon: BatteryCharging,
    name: "Battery boost",
    desc: "Jump-start a dead battery or get an in-place battery swap with a 12-month warranty.",
    price: "From ₦7,000",
    eta: "~15 min",
  },
  {
    Icon: Disc3,
    name: "Tire change",
    desc: "Spare swap, puncture patch or full replacement with verified Nigerian tire suppliers.",
    price: "From ₦10,000",
    eta: "~20 min",
  },
  {
    Icon: KeyRound,
    name: "Lockout assistance",
    desc: "Locked out of your car? Non-destructive entry by background-checked locksmiths.",
    price: "From ₦10,000",
    eta: "~20 min",
  },
  {
    Icon: CarTaxiFront,
    name: "Premium car rental",
    desc: "Sedan, SUV or pickup — daily or weekly. Delivered to your door with fuel and insurance included.",
    price: "From ₦15,000/day",
    eta: "Same day",
    badge: "FLEET",
  },
];

export default function Services() {
  return (
    <section id="services" className="section bg-white">
      <div className="container-page">
        <div className="max-w-3xl">
          <h2 className="h2 text-navy">Explore what you can do with Maxton</h2>
          <p className="mt-4 text-ink-500 text-base md:text-lg max-w-2xl">
            Transparent flat rates. Verified providers. Insured payouts. Whether it&rsquo;s a flat tire on the Third Mainland or a dead battery in Ikeja — we route the closest pro to you.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map(({ Icon, name, desc, price, eta, badge }) => (
            <div
              key={name}
              className="group relative rounded-2xl bg-ink-50 hover:bg-white border border-transparent hover:border-ink-200 hover:shadow-cardLg transition p-7"
            >
              {badge && (
                <div className="absolute -top-2.5 left-7 rounded-full bg-navy px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.18em] text-white">
                  {badge}
                </div>
              )}
              <div className="flex items-start justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-navy shadow-card">
                  <Icon size={22} />
                </div>
                <ArrowUpRight size={18} className="text-ink-300 transition group-hover:text-navy" />
              </div>
              <h3 className="h3 mt-5 text-navy">{name}</h3>
              <p className="mt-2.5 text-sm text-ink-500 leading-relaxed">{desc}</p>
              <div className="mt-6 flex items-center justify-between border-t border-ink-200 pt-4">
                <span className="text-sm font-extrabold text-navy">{price}</span>
                <span className="text-xs font-semibold text-ink-500">ETA {eta}</span>
              </div>
              <button className="mt-5 inline-flex items-center justify-center rounded-full bg-white border border-ink-200 px-4 py-2 text-[12px] font-bold text-navy hover:bg-navy hover:text-white hover:border-navy transition">
                Details
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

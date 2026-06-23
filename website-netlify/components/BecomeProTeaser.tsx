import Link from "next/link";
import Image from "next/image";
import { TrendingUp, Calendar, Shield, ArrowRight } from "lucide-react";

const PERKS = [
  { Icon: TrendingUp, k: "₦350k", v: "Avg. top-pro earnings/month" },
  { Icon: Calendar, k: "Flexible", v: "Set your own hours" },
  { Icon: Shield, k: "Covered", v: "On-the-job insurance included" },
];

export default function BecomeProTeaser() {
  return (
    <section className="section bg-ink-50">
      <div className="container-page">
        <div className="overflow-hidden rounded-3xl bg-navy text-white">
          <div className="grid lg:grid-cols-2">
            <div className="relative aspect-[4/3] lg:aspect-auto lg:min-h-[500px]">
              <Image
                src="https://images.unsplash.com/photo-1687422810308-9841bbd740d7?auto=format&fit=crop&w=900&q=80"
                alt="Maxton Pro driver"
                fill
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-navy/40 via-transparent to-navy/30 lg:from-transparent lg:to-navy" />
            </div>
            <div className="p-8 md:p-14 flex flex-col justify-center">
              <span className="eyebrow-light">• Become a Pro</span>
              <h2 className="h2 mt-3 text-white">Drive your business forward with Maxton.</h2>
              <p className="mt-4 text-white/80 max-w-md">
                Tow operators, mobile mechanics, locksmiths and battery techs — join the verified network powering rescues across Nigeria.
              </p>

              <div className="mt-8 grid gap-4 sm:grid-cols-3">
                {PERKS.map(({ Icon, k, v }) => (
                  <div key={v} className="rounded-2xl border border-white/15 bg-white/5 p-4 backdrop-blur">
                    <Icon size={18} className="text-white/80" />
                    <div className="mt-3 font-display text-lg font-black tracking-tight">{k}</div>
                    <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-white/60 mt-1">{v}</div>
                  </div>
                ))}
              </div>

              <div className="mt-8 flex flex-col sm:flex-row gap-3">
                <Link href="/become-a-pro" className="btn-light">
                  Apply now
                  <ArrowRight size={16} />
                </Link>
                <Link href="/become-a-pro#requirements" className="btn-outline-light">
                  Requirements
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

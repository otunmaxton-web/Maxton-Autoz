import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Phone, ShieldCheck, Star, Navigation } from "lucide-react";

export default function Hero() {
  return (
    <section className="relative isolate overflow-hidden bg-navy text-white">
      {/* Background image */}
      <div className="absolute inset-0 -z-10">
        <Image
          src="https://images.pexels.com/photos/19273958/pexels-photo-19273958.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=1600"
          alt="Luxury car at night on urban road"
          fill
          priority
          className="object-cover opacity-40"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-navy/85 via-navy/80 to-navy" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(90,168,255,0.18),_transparent_55%)]" />
      </div>

      <div className="container-page pt-14 md:pt-20 pb-24 md:pb-32 relative">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 backdrop-blur">
            <span className="pulse-dot" />
            <span className="ml-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/85">
              Now live in Lagos
            </span>
          </div>

          <h1 className="h1 mt-7 text-white">
            Stranded?
            <br />
            <span className="text-white">We&rsquo;re on our way</span>
            <span className="text-white/40"> —</span>
            <br />
            <span className="bg-gradient-to-r from-white via-white/90 to-white/60 bg-clip-text text-transparent">
              in 15 minutes.
            </span>
          </h1>

          <p className="mt-6 max-w-xl text-base md:text-lg text-white/75 leading-relaxed">
            Premium 24/7 roadside rescue and on-demand mechanics across Nigeria.
            One tap, verified pros, live tracking and insured payouts.
          </p>

          <div className="mt-9 flex flex-col sm:flex-row gap-3">
            <Link href="#download" className="btn-light !py-4 !px-7 text-sm">
              Get the app
              <ArrowRight size={16} />
            </Link>
            <a href="tel:+2348000000000" className="btn-outline-light !py-4 !px-7 text-sm">
              <Phone size={16} />
              Call dispatch
            </a>
          </div>

          {/* Trust strip */}
          <div className="mt-12 grid grid-cols-3 gap-4 max-w-lg">
            {[
              { Icon: ShieldCheck, label: "Verified pros" },
              { Icon: Star, label: "4.9 ★ rated" },
              { Icon: Navigation, label: "Live tracking" },
            ].map(({ Icon, label }) => (
              <div key={label} className="flex items-center gap-2">
                <Icon size={16} className="text-white/80" />
                <span className="text-[12px] font-semibold text-white/80">{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Floating dispatch card */}
        <div className="hidden lg:block absolute right-8 top-1/2 -translate-y-1/2 w-[340px]">
          <div className="rounded-3xl border border-white/15 bg-white/95 p-5 text-navy shadow-cardLg backdrop-blur">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5">
                <span className="pulse-dot" />
                <span className="ml-3 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-700">Dispatching</span>
              </div>
              <span className="text-[10px] font-bold text-ink-500">#BKG-7B40</span>
            </div>
            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                <Navigation size={18} />
              </div>
              <div className="flex-1">
                <div className="text-sm font-extrabold">Light-duty Tow</div>
                <div className="text-xs text-ink-500">Tunde A. · Flatbed</div>
              </div>
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-ink-500">ETA</div>
                <div className="text-lg font-black">12m</div>
              </div>
            </div>
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-ink-100">
              <div className="h-full w-2/3 rounded-full bg-navy" />
            </div>
            <div className="mt-4 grid grid-cols-3 text-[10px] uppercase tracking-wider">
              <div className="font-bold text-navy">Confirmed</div>
              <div className="text-center font-bold text-navy">En route</div>
              <div className="text-right text-ink-400">Arrived</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

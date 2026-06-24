import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SERVICES } from "@/lib/services";

export default function Services() {
  return (
    <section id="services" className="section bg-white">
      <div className="container-page">
        <div className="max-w-3xl">
          <span className="eyebrow">• What we do</span>
          <h2 className="h2 mt-3 text-navy">Explore what you can do with Maxton</h2>
          <p className="mt-4 text-ink-500 text-base md:text-lg max-w-2xl">
            Twelve professional automotive services — every one bookable online, every one with transparent flat-rate pricing, every one insured.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map(({ slug, icon: Icon, name, short, startingAt, duration, badge }) => (
            <Link
              key={slug}
              href={`/services/${slug}`}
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
              <p className="mt-2.5 text-sm text-ink-500 leading-relaxed line-clamp-2">{short}</p>
              <div className="mt-6 flex items-center justify-between border-t border-ink-200 pt-4">
                <span className="text-sm font-extrabold text-navy">From {startingAt}</span>
                <span className="text-xs font-semibold text-ink-500">{duration}</span>
              </div>
              <span className="mt-5 inline-flex items-center justify-center rounded-full bg-white border border-ink-200 px-4 py-2 text-[12px] font-bold text-navy group-hover:bg-navy group-hover:text-white group-hover:border-navy transition">
                View details
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

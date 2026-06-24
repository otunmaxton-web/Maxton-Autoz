import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ArrowUpRight, Check, Clock, Phone, ShieldCheck } from "lucide-react";
import { SERVICES, getService } from "@/lib/services";
import type { Metadata } from "next";

export function generateStaticParams() {
  return SERVICES.map((s) => ({ slug: s.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const s = getService(params.slug);
  if (!s) return { title: "Service not found" };
  return {
    title: `${s.name} | Maxton Autoz & Services`,
    description: s.long,
    openGraph: { title: `${s.name} | Maxton Autoz`, description: s.short },
  };
}

export default function ServiceDetail({ params }: { params: { slug: string } }) {
  const s = getService(params.slug);
  if (!s) notFound();
  const Icon = s.icon;
  const related = SERVICES.filter((x) => x.slug !== s.slug).slice(0, 3);

  return (
    <>
      {/* Hero */}
      <section className="bg-navy text-white relative isolate overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(224,185,106,0.18),transparent_55%)]" />
        <div className="container-page py-16 md:py-24 relative">
          <Link href="/#services" className="text-[12px] font-semibold text-white/70 hover:text-white inline-flex items-center gap-1">
            ← All services
          </Link>
          <div className="mt-6 flex items-start gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gold text-navy">
              <Icon size={28} />
            </div>
            <div>
              <span className="eyebrow-light">• {s.badge || "Service"}</span>
              <h1 className="h1 mt-2 text-white max-w-3xl">{s.name}</h1>
              <p className="mt-4 text-white/75 max-w-2xl text-base md:text-lg">{s.long}</p>
            </div>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-5 text-white/70 text-sm">
            <span className="inline-flex items-center gap-1.5"><Clock size={14} className="text-gold" /> Avg duration: {s.duration}</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-gold" /> Insured & warranted</span>
            <span className="text-gold font-bold">Starting at {s.startingAt}</span>
          </div>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link href={`/book?service=${s.slug}`} className="btn-light !py-4 !px-7">Book this service <ArrowRight size={16} /></Link>
            <Link href={`/quote?service=${s.slug}`} className="btn-outline-light !py-4 !px-7">Get a quote</Link>
            <a href="tel:+2348109964986" className="btn-outline-light !py-4 !px-7"><Phone size={16} /> Call dispatch</a>
          </div>
        </div>
      </section>

      {/* What's included */}
      <section className="section bg-white">
        <div className="container-page grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span className="eyebrow">• What's included</span>
            <h2 className="h2 mt-3 text-navy">Every job covered, end-to-end.</h2>
            <p className="mt-4 text-ink-500">Flat-rate quotes confirmed before dispatch — no surge, no surprises, full insurance coverage.</p>
          </div>
          <div className="lg:col-span-7">
            <ul className="card p-7 space-y-3">
              {s.highlights.map((h) => (
                <li key={h} className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-navy text-white shrink-0"><Check size={14} /></span>
                  <span className="text-[15px] text-ink-700">{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Related services */}
      <section className="section bg-ink-50">
        <div className="container-page">
          <h2 className="h2 text-navy">Other services you might need</h2>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {related.map((r) => {
              const RIcon = r.icon;
              return (
                <Link key={r.slug} href={`/services/${r.slug}`} className="group card p-6 hover:shadow-cardLg transition">
                  <div className="flex items-start justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white"><RIcon size={18} /></div>
                    <ArrowUpRight size={16} className="text-ink-300 group-hover:text-navy" />
                  </div>
                  <h3 className="mt-4 text-base font-extrabold text-navy">{r.name}</h3>
                  <p className="mt-1.5 text-sm text-ink-500 line-clamp-2">{r.short}</p>
                  <div className="mt-4 pt-3 border-t border-ink-100 text-xs font-bold text-navy">From {r.startingAt}</div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}

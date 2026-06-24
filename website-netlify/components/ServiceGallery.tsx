import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

type Tile = { src: string; alt: string; label: string; tag: string; href?: string };

const TILES: Tile[] = [
  {
    src: "https://images.unsplash.com/photo-1615906655593-ad0386982a0f?auto=format&fit=crop&w=1200&q=80",
    alt: "Mechanic working on engine",
    label: "Engine diagnostics",
    tag: "OBD-II scan",
    href: "/services/engine-diagnostics",
  },
  {
    src: "https://images.pexels.com/photos/7807035/pexels-photo-7807035.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Mechanic with lug wrench changing tire",
    label: "Tire service",
    tag: "Swap & balance",
    href: "/services/tire-service",
  },
  {
    src: "https://images.pexels.com/photos/33814736/pexels-photo-33814736.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Car on hydraulic lift in workshop",
    label: "Workshop service",
    tag: "Full maintenance",
    href: "/services/mobile-mechanic",
  },
  {
    src: "https://images.pexels.com/photos/36044141/pexels-photo-36044141.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Brake disc and pad service",
    label: "Brake service",
    tag: "OEM parts",
    href: "/services/brake-service",
  },
  {
    src: "https://images.pexels.com/photos/8478259/pexels-photo-8478259.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Engine maintenance close-up",
    label: "Oil change",
    tag: "Premium oils",
    href: "/services/oil-change",
  },
  {
    src: "https://images.unsplash.com/photo-1625047509248-ec889cbff17f?auto=format&fit=crop&w=1200&q=80",
    alt: "Mechanic inspecting engine bay",
    label: "Vehicle inspection",
    tag: "50-point report",
    href: "/services/vehicle-inspection",
  },
  {
    src: "https://images.pexels.com/photos/4489704/pexels-photo-4489704.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Mechanic inspecting lifted car underbody",
    label: "Pre-purchase check",
    tag: "Buy with confidence",
    href: "/services/purchase-inspection",
  },
  {
    src: "https://images.unsplash.com/photo-1676018366904-c083ed678e60?auto=format&fit=crop&w=1200&q=80",
    alt: "Mechanic in workshop garage",
    label: "Fleet maintenance",
    tag: "Corporate plans",
    href: "/services/fleet-maintenance",
  },
];

export default function ServiceGallery() {
  return (
    <section className="section bg-white">
      <div className="container-page">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div className="max-w-2xl">
            <span className="eyebrow">• Workshop in action</span>
            <h2 className="h2 mt-3 text-navy">Real work. Real pros.</h2>
            <p className="mt-4 text-ink-500 text-base md:text-lg">
              Every job documented. Every part traceable. A glimpse of what happens when you book a service.
            </p>
          </div>
          <Link href="/#services" className="inline-flex items-center gap-1.5 text-sm font-bold text-navy hover:text-navy-deep">
            All services <ArrowRight size={14} />
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
          {TILES.map((t, i) => (
            <Link
              key={t.label}
              href={t.href ?? "#"}
              className={`group relative overflow-hidden rounded-2xl border border-ink-200 bg-ink-50 ${
                i === 0 || i === 3 ? "row-span-2 aspect-[3/4] md:aspect-auto md:min-h-[400px]" : "aspect-square"
              }`}
            >
              <Image
                src={t.src}
                alt={t.alt}
                fill
                sizes="(max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                className="object-cover transition duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy/85 via-navy/10 to-transparent" />
              <div className="absolute bottom-3 left-3 right-3">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold">{t.tag}</div>
                <div className="mt-0.5 text-sm md:text-base font-extrabold text-white">{t.label}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

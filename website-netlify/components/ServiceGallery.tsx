import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

type Tile = { src: string; alt: string; label: string; tag: string; href?: string };

// Authentic Nigerian / African automotive workshop imagery.
const TILES: Tile[] = [
  {
    src: "https://images.pexels.com/photos/12555015/pexels-photo-12555015.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Nigerian mechanic working on a vehicle engine",
    label: "Engine diagnostics",
    tag: "OBD-II scan",
    href: "/services/engine-diagnostics",
  },
  {
    src: "https://images.pexels.com/photos/31928799/pexels-photo-31928799.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Young Nigerian mechanic in workwear servicing a vehicle outdoors",
    label: "Roadside assistance",
    tag: "Lagos-wide",
    href: "/services/roadside-assistance",
  },
  {
    src: "https://images.pexels.com/photos/12555010/pexels-photo-12555010.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Nigerian mechanics doing wheel maintenance",
    label: "Tire service",
    tag: "Swap & balance",
    href: "/services/tire-service",
  },
  {
    src: "https://images.pexels.com/photos/12555014/pexels-photo-12555014.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Team of Nigerian mechanics working together",
    label: "Workshop service",
    tag: "Full maintenance",
    href: "/services/mobile-mechanic",
  },
  {
    src: "https://images.pexels.com/photos/12555012/pexels-photo-12555012.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Nigerian mechanic doing outdoor engine repair",
    label: "Mobile mechanic",
    tag: "We come to you",
    href: "/services/mobile-mechanic",
  },
  {
    src: "https://images.pexels.com/photos/36044141/pexels-photo-36044141.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Brake disc and pad service at auto garage",
    label: "Brake service",
    tag: "OEM parts",
    href: "/services/brake-service",
  },
  {
    src: "https://images.pexels.com/photos/8985712/pexels-photo-8985712.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Mechanic in blue overalls and protective gloves inspecting a vehicle engine",
    label: "Vehicle inspection",
    tag: "50-point report",
    href: "/services/vehicle-inspection",
  },
  {
    src: "https://images.pexels.com/photos/4489734/pexels-photo-4489734.jpeg?auto=compress&cs=tinysrgb&w=1200",
    alt: "Professional mechanic with diagnostic tool servicing a vehicle",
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
            <h2 className="h2 mt-3 text-navy">Nigerian pros. Real work.</h2>
            <p className="mt-4 text-ink-500 text-base md:text-lg">
              Every job documented. Every part traceable. A glimpse of what happens when you book a service with verified Nigerian technicians.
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

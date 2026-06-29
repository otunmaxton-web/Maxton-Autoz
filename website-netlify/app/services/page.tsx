/**
 * /services — index page listing all 6 top-level categories.
 *
 * Direct-URL entry point for the catalog. Reuses the same <Services/> grid
 * the homepage uses, with a richer header. ISR keeps it fast.
 */
import type { Metadata } from "next";
import Services from "@/components/Services";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "All Services | Maxton Autoz & Services",
  description: "Browse every Maxton Autoz service category — Mobile Mechanic, Tow, Tire, Battery, Car Rental, and more. Transparent flat-rate pricing across Lagos.",
  openGraph: {
    title: "All Services | Maxton Autoz",
    description: "Browse every service category — Mobile Mechanic, Tow, Tire, Battery, Car Rental, and more.",
  },
};

export default function ServicesIndex() {
  return (
    <>
      <section className="bg-navy text-white relative isolate overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(224,185,106,0.18),transparent_55%)]" />
        <div className="container-page py-14 md:py-20 relative">
          <span className="eyebrow-light">• Service catalog</span>
          <h1 className="h1 mt-2 text-white">Browse all services</h1>
          <p className="mt-4 text-white/75 max-w-2xl text-base md:text-lg">
            Pick a category to see the sub-services we cover. Flat-rate pricing on every job,
            insured dispatch 24/7 across Lagos.
          </p>
        </div>
      </section>
      <Services />
    </>
  );
}

// Single source of truth for all 12 services.
// Used by /components/Services.tsx (grid), /app/services/[slug]/page.tsx (detail), and the booking + quote forms.
import {
  Car, Wrench, ClipboardCheck, Activity, Disc3, Droplets, BatteryCharging,
  Circle, Sparkles, Truck, Search, Briefcase,
  type LucideIcon,
} from "lucide-react";

export type Service = {
  slug: string;
  name: string;
  icon: LucideIcon;
  short: string;
  long: string;
  startingAt: string;          // NGN, formatted
  badge?: string;
  highlights: string[];
  duration: string;
};

/** Catalog categories that are visible but not bookable yet ("COMING SOON").
 * Server-side enforcement lives in netlify/functions/booking.mts and is
 * admin-configurable via the `coming_soon_services` site setting. */
export const COMING_SOON_SLUGS = new Set(["car_rental_fleet", "maxton_premium"]);
export const isComingSoon = (slug?: string | null) => !!slug && COMING_SOON_SLUGS.has(slug);

export const SERVICES: Service[] = [
  { slug: "roadside-assistance", name: "Roadside Assistance", icon: Car,
    short: "24/7 emergency rescue — jump starts, fuel delivery, lockouts.",
    long: "Stuck on the road? Our dispatch team routes the nearest verified pro to your location within 15 minutes on average. Insured chain-of-custody from pickup to drop-off.",
    startingAt: "₦18,000", duration: "~25 min", badge: "24/7",
    highlights: ["Lagos-wide coverage", "Average 15-min ETA", "Insured payouts", "Live tracking"] },
  { slug: "mobile-mechanic", name: "Mobile Mechanic", icon: Wrench,
    short: "Certified mechanic at your location — diagnostics, repairs, fluids.",
    long: "No more towing to a workshop. Our mobile mechanics arrive with the tools and parts to handle most repairs on-site — your home, office, or roadside.",
    startingAt: "₦20,000", duration: "~35 min",
    highlights: ["Certified technicians", "On-site repairs", "Genuine parts", "90-day warranty"] },
  { slug: "vehicle-inspection", name: "Vehicle Inspection", icon: ClipboardCheck,
    short: "50-point bumper-to-bumper inspection with digital report.",
    long: "Comprehensive health check covering brakes, suspension, fluids, electrical, tires, lights, and engine. Receive a digital PDF report with photos and recommendations.",
    startingAt: "₦12,000", duration: "~45 min",
    highlights: ["50-point checklist", "Digital PDF report", "Photo evidence", "Service recommendations"] },
  { slug: "engine-diagnostics", name: "Engine Diagnostics", icon: Activity,
    short: "OBD-II scan + expert interpretation of fault codes.",
    long: "Check engine light on? We connect a professional OBD-II scanner, read every fault code, and explain root causes + repair options in plain English.",
    startingAt: "₦10,000", duration: "~30 min", badge: "DIAGNOSTIC",
    highlights: ["Pro-grade OBD-II scanner", "Plain-English explanation", "Repair cost estimates", "Multi-brand support"] },
  { slug: "brake-service", name: "Brake Service", icon: Disc3,
    short: "Pad/rotor replacement, brake fluid flush, caliper service.",
    long: "Soft pedal, squeaking, vibration? We diagnose and replace pads, rotors, calipers, or hydraulic components using OEM-grade parts.",
    startingAt: "₦25,000", duration: "~90 min",
    highlights: ["OEM-grade parts", "12-month warranty", "Free brake inspection", "Hydraulic flush"] },
  { slug: "oil-change", name: "Oil Change", icon: Droplets,
    short: "Full synthetic or semi-synthetic oil + filter change.",
    long: "Fast, clean, in-and-out service using premium oil brands (Mobil 1, Total, Shell). Includes filter replacement and fluid top-ups.",
    startingAt: "₦15,000", duration: "~30 min",
    highlights: ["Premium oil brands", "OEM filter included", "Fluid top-ups", "Free inspection"] },
  { slug: "battery-replacement", name: "Battery Replacement", icon: BatteryCharging,
    short: "In-place battery swap with 24-month warranty.",
    long: "Dead battery? We arrive with a tested replacement matched to your vehicle, install on-site, and recycle your old one. 24-month warranty included.",
    startingAt: "₦45,000", duration: "~20 min",
    highlights: ["Tested batteries", "24-month warranty", "Free recycling", "On-site install"] },
  { slug: "tire-service", name: "Tire Service", icon: Circle,
    short: "Tire replacement, rotation, balancing, alignment.",
    long: "From a single tire swap to a full set with alignment. We stock verified Nigerian and imported tire brands at transparent flat prices.",
    startingAt: "₦10,000", duration: "~45 min",
    highlights: ["Verified tire brands", "Wheel balancing", "Alignment service", "Free pressure check"] },
  { slug: "car-detailing", name: "Car Detailing", icon: Sparkles,
    short: "Interior + exterior detailing, ceramic coat, paint correction.",
    long: "Showroom-grade detail. Hand-wash, clay bar, polish, interior shampoo, leather treatment, and optional ceramic coating for long-term paint protection.",
    startingAt: "₦30,000", duration: "~3 hrs", badge: "PREMIUM",
    highlights: ["Showroom finish", "Ceramic coat available", "Interior shampoo", "Paint correction"] },
  { slug: "fleet-maintenance", name: "Fleet Maintenance", icon: Truck,
    short: "Scheduled maintenance for corporate vehicle fleets.",
    long: "Dedicated account manager, monthly health reports, bulk pricing, and on-demand call-outs for dealerships, logistics companies, and corporate fleets.",
    startingAt: "Custom", duration: "By contract", badge: "FLEET",
    highlights: ["Account manager", "Monthly reports", "Volume pricing", "Custom SLA"] },
  { slug: "purchase-inspection", name: "Pre-Purchase Inspection", icon: Search,
    short: "Independent inspection before you buy a used car.",
    long: "Buying used? We meet you at the seller and run a full pre-purchase inspection — mechanical, structural, electrical, paperwork. Save tens of thousands on hidden problems.",
    startingAt: "₦25,000", duration: "~90 min", badge: "PROTECT",
    highlights: ["Independent verdict", "VIN history check", "Frame & paint scan", "Negotiation report"] },
  { slug: "auto-consulting", name: "Auto Consulting", icon: Briefcase,
    short: "Expert advice on buying, selling, importing, or financing.",
    long: "Need a second opinion on a quote? Importing from abroad? Financing options? Our consultants give independent, transparent advice without sales pressure.",
    startingAt: "₦15,000", duration: "By session",
    highlights: ["Independent advice", "Import guidance", "Financing options", "Sale negotiation"] },
];

export function getService(slug: string): Service | undefined {
  return SERVICES.find((s) => s.slug === slug);
}

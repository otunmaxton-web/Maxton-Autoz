/**
 * Service catalog seed data (mirror of FastAPI's SERVICES constant).
 *
 * Used by:
 *   - admin-services-seed.mts (POST /api/admin/services/seed) to bulk-insert
 *     into Postgres on first deploy.
 *   - services.mts (GET /api/v2/services) as a hard-coded fallback when the
 *     services table is empty (zero-config deploy).
 *
 * Prices are kobo (Nigerian Naira * 100). null = quote on inquiry.
 */
export type SeedSubservice = {
  slug: string;
  name: string;
  description: string;
  base_price_kobo: number | null;
  market_low_kobo: number | null;
  market_high_kobo: number | null;
  eta_min: number | null;
};

export type SeedService = {
  slug: string;
  category: string;
  name: string;
  description: string;
  icon: string;
  base_price_kobo: number | null;
  eta_min: number | null;
  subservices?: SeedSubservice[];
};

export const SERVICE_SEED: SeedService[] = [
  {
    slug: "mechanic",
    category: "mechanic",
    name: "Mobile Mechanic",
    description: "Certified mechanic at your location",
    icon: "wrench",
    base_price_kobo: 2000000,
    eta_min: 35,
    subservices: [
      { slug: "mech_inspection", name: "Inspection", description: "Full vehicle inspection & report", base_price_kobo: 800000, market_low_kobo: 500000, market_high_kobo: 1000000, eta_min: 30 },
      { slug: "mech_diagnostic", name: "Diagnostic", description: "OBD-II computer scan + fault analysis", base_price_kobo: 1500000, market_low_kobo: 1000000, market_high_kobo: 2000000, eta_min: 35 },
      { slug: "mech_oil_change", name: "Oil Change", description: "Engine oil + filter change (5W-30 standard)", base_price_kobo: 2000000, market_low_kobo: 1500000, market_high_kobo: 2500000, eta_min: 40 },
      { slug: "mech_brake_replacement", name: "Brake Replacement", description: "Front or rear pad replacement (per axle)", base_price_kobo: 3500000, market_low_kobo: 2500000, market_high_kobo: 5000000, eta_min: 75 },
      { slug: "mech_alternator", name: "Alternator Replacement", description: "Alternator unit + belt replacement", base_price_kobo: 6000000, market_low_kobo: 4500000, market_high_kobo: 9000000, eta_min: 120 },
      { slug: "mech_starter", name: "Starter Replacement", description: "Starter motor replacement & test", base_price_kobo: 5500000, market_low_kobo: 4000000, market_high_kobo: 7500000, eta_min: 90 },
      { slug: "mech_engine_repair", name: "Engine Repair", description: "General engine repair, quoted on inspection", base_price_kobo: null, market_low_kobo: 10000000, market_high_kobo: 80000000, eta_min: 240 },
      { slug: "mech_transmission_inspection", name: "Transmission Inspection", description: "Auto/manual transmission health check", base_price_kobo: 1500000, market_low_kobo: 1000000, market_high_kobo: 2500000, eta_min: 45 },
      { slug: "mech_cooling", name: "Cooling System Repair", description: "Radiator, hoses, water pump diagnostics & repair", base_price_kobo: 4500000, market_low_kobo: 3000000, market_high_kobo: 7500000, eta_min: 90 },
      { slug: "mech_suspension", name: "Suspension Repair", description: "Shock absorbers, struts, ball joints (per side)", base_price_kobo: 4500000, market_low_kobo: 3000000, market_high_kobo: 8000000, eta_min: 90 },
    ],
  },
  {
    slug: "towing",
    category: "tow",
    name: "Towing",
    description: "Professional towing across Lagos & Nigeria",
    icon: "truck",
    base_price_kobo: 1800000,
    eta_min: 25,
    subservices: [
      { slug: "tow_local", name: "Local Tow", description: "Standard car towing within Lagos (up to 15 km)", base_price_kobo: 1800000, market_low_kobo: 1500000, market_high_kobo: 3000000, eta_min: 25 },
      { slug: "tow_long_distance", name: "Long Distance Tow", description: "Inter-state towing (per 50km)", base_price_kobo: 8000000, market_low_kobo: 5000000, market_high_kobo: 15000000, eta_min: 60 },
      { slug: "tow_motorcycle", name: "Motorcycle Tow", description: "Motorcycle / scooter recovery", base_price_kobo: 1200000, market_low_kobo: 800000, market_high_kobo: 2000000, eta_min: 25 },
      { slug: "tow_flatbed", name: "Flatbed Tow", description: "Flatbed for luxury / low-clearance vehicles", base_price_kobo: 3500000, market_low_kobo: 2500000, market_high_kobo: 5500000, eta_min: 35 },
      { slug: "tow_accident_recovery", name: "Accident Recovery", description: "Crashed vehicle recovery (insurance accepted)", base_price_kobo: 5500000, market_low_kobo: 3500000, market_high_kobo: 12000000, eta_min: 40 },
    ],
  },
  {
    slug: "battery",
    category: "battery",
    name: "Battery Assistance",
    description: "Jump start, test, replace -- anywhere",
    icon: "battery-charging",
    base_price_kobo: 700000,
    eta_min: 15,
    subservices: [
      { slug: "battery_boost", name: "Battery Boost", description: "Jump start your dead battery", base_price_kobo: 700000, market_low_kobo: 500000, market_high_kobo: 1200000, eta_min: 15 },
      { slug: "battery_test", name: "Battery Testing", description: "Multi-meter health + CCA test", base_price_kobo: 500000, market_low_kobo: 300000, market_high_kobo: 800000, eta_min: 15 },
      { slug: "battery_replacement", name: "Battery Replacement", description: "New battery install (price excl. battery)", base_price_kobo: 1500000, market_low_kobo: 1000000, market_high_kobo: 2500000, eta_min: 30 },
      { slug: "battery_delivery", name: "Battery Delivery", description: "OEM battery sourced & delivered", base_price_kobo: 2500000, market_low_kobo: 1800000, market_high_kobo: 6500000, eta_min: 60 },
    ],
  },
  {
    slug: "lockout",
    category: "lockout",
    name: "Lockout Assistance",
    description: "Locked out? We can help.",
    icon: "key",
    base_price_kobo: 1000000,
    eta_min: 20,
    subservices: [
      { slug: "lockout_vehicle", name: "Vehicle Unlock", description: "Car door unlock without damage", base_price_kobo: 1000000, market_low_kobo: 800000, market_high_kobo: 2000000, eta_min: 20 },
      { slug: "lockout_trunk", name: "Trunk Unlock", description: "Trunk / boot unlock", base_price_kobo: 1200000, market_low_kobo: 1000000, market_high_kobo: 2500000, eta_min: 25 },
      { slug: "lockout_key_retrieval", name: "Key Retrieval", description: "Keys locked inside the car retrieved", base_price_kobo: 1000000, market_low_kobo: 800000, market_high_kobo: 2000000, eta_min: 25 },
      { slug: "lockout_smartkey", name: "Smart Key Assistance", description: "Smart key / dead-fob assistance", base_price_kobo: 1800000, market_low_kobo: 1200000, market_high_kobo: 3500000, eta_min: 30 },
    ],
  },
  {
    slug: "tire",
    category: "tire",
    name: "Tire Services",
    description: "Change, repair, inflate -- on the spot",
    icon: "circle",
    base_price_kobo: 1000000,
    eta_min: 20,
    subservices: [
      { slug: "tire_change", name: "Tire Change", description: "Flat tire replacement with spare", base_price_kobo: 1000000, market_low_kobo: 800000, market_high_kobo: 1800000, eta_min: 20 },
      { slug: "tire_repair", name: "Tire Repair", description: "Puncture patching / plug", base_price_kobo: 800000, market_low_kobo: 500000, market_high_kobo: 1500000, eta_min: 25 },
      { slug: "tire_inflation", name: "Tire Inflation", description: "Mobile inflation + pressure check", base_price_kobo: 400000, market_low_kobo: 300000, market_high_kobo: 700000, eta_min: 15 },
      { slug: "tire_spare_install", name: "Spare Tire Installation", description: "Spare swap + safe disposal of flat", base_price_kobo: 1200000, market_low_kobo: 800000, market_high_kobo: 2000000, eta_min: 20 },
    ],
  },
  {
    slug: "roadside",
    category: "roadside",
    name: "Roadside Assistance",
    description: "Fuel, winch, recovery -- 24/7",
    icon: "alert-circle",
    base_price_kobo: 1500000,
    eta_min: 25,
    subservices: [
      { slug: "roadside_fuel_delivery", name: "Fuel Delivery", description: "PMS / diesel delivered to your stranded vehicle", base_price_kobo: 1500000, market_low_kobo: 1000000, market_high_kobo: 3000000, eta_min: 30 },
      { slug: "roadside_winch", name: "Winch Service", description: "Stuck vehicle winched out", base_price_kobo: 3500000, market_low_kobo: 2500000, market_high_kobo: 5500000, eta_min: 35 },
      { slug: "roadside_off_road_recovery", name: "Off Road Recovery", description: "4x4 + winch combo for off-road incidents", base_price_kobo: 6500000, market_low_kobo: 5000000, market_high_kobo: 15000000, eta_min: 50 },
      { slug: "roadside_emergency_recovery", name: "Emergency Recovery", description: "24/7 priority dispatch for emergencies", base_price_kobo: 4500000, market_low_kobo: 3000000, market_high_kobo: 10000000, eta_min: 20 },
    ],
  },
  {
    slug: "inspection",
    category: "inspection",
    name: "Vehicle Inspection",
    description: "Certified inspections at your driveway",
    icon: "clipboard",
    base_price_kobo: 2500000,
    eta_min: 60,
    subservices: [
      { slug: "inspection_safety", name: "Safety Inspection", description: "Road-worthy safety inspection (brakes, lights, tires)", base_price_kobo: 2000000, market_low_kobo: 1500000, market_high_kobo: 3500000, eta_min: 45 },
      { slug: "inspection_insurance", name: "Insurance Inspection", description: "Pre-claim documentation + photos", base_price_kobo: 3000000, market_low_kobo: 2500000, market_high_kobo: 5000000, eta_min: 60 },
      { slug: "inspection_commercial", name: "Commercial Inspection", description: "Fleet / commercial-vehicle inspection package", base_price_kobo: 5000000, market_low_kobo: 4000000, market_high_kobo: 9000000, eta_min: 90 },
      { slug: "inspection_pre_purchase", name: "Pre Purchase Inspection", description: "Buying used? Full inspection + report", base_price_kobo: 3500000, market_low_kobo: 2500000, market_high_kobo: 6000000, eta_min: 60 },
    ],
  },
  {
    slug: "car_rental",
    category: "rental",
    name: "Car Rental",
    description: "On-demand car rental -- daily / hourly",
    icon: "car",
    base_price_kobo: 1500000,
    eta_min: 45,
    subservices: [
      { slug: "rental_economy", name: "Economy", description: "Compact sedan (per day)", base_price_kobo: 1500000, market_low_kobo: 1200000, market_high_kobo: 2500000, eta_min: 45 },
      { slug: "rental_suv", name: "SUV", description: "Mid-size SUV (per day)", base_price_kobo: 3500000, market_low_kobo: 2500000, market_high_kobo: 5000000, eta_min: 60 },
      { slug: "rental_truck", name: "Truck", description: "Pickup truck (per day)", base_price_kobo: 5000000, market_low_kobo: 3500000, market_high_kobo: 6000000, eta_min: 75 },
      { slug: "rental_luxury", name: "Luxury", description: "Luxury sedan / executive class (per day)", base_price_kobo: 8500000, market_low_kobo: 6000000, market_high_kobo: 18000000, eta_min: 90 },
      { slug: "rental_daily", name: "Daily Rental", description: "Standard daily rental package", base_price_kobo: 1500000, market_low_kobo: 1200000, market_high_kobo: 3500000, eta_min: 45 },
      { slug: "rental_weekly", name: "Weekly Rental", description: "7-day rental package (10% off daily)", base_price_kobo: 9500000, market_low_kobo: 7500000, market_high_kobo: 18000000, eta_min: 60 },
    ],
  },
];

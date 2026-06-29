/**
 * Service catalog seed (2026-Q2 Phase 5B unification).
 *
 * Six top-level categories per product mandate:
 *   1. Mobile Mechanic
 *   2. Light Duty Tow
 *   3. Heavy Duty Tow
 *   4. Tire Change
 *   5. Battery Boost / Battery Replacement
 *   6. Car Rental Fleet
 *
 * Prices are kobo (Nigerian Naira × 100). null = quote on inquiry.
 * `custom_quote: true` forces "Custom Quote Required" in the UI even if
 * price columns are populated (defensive flag for Fleet Maintenance, etc.).
 *
 * Features are short bullet strings displayed under "Included" on the
 * service detail screen.
 */
export type SeedSubservice = {
  slug: string;
  name: string;
  short_description: string;
  description: string;
  base_price_kobo: number | null;
  min_price_kobo: number | null;
  max_price_kobo: number | null;
  weekly_price_kobo?: number | null;
  monthly_price_kobo?: number | null;
  estimated_duration_min: number | null;
  custom_quote?: boolean;
  features?: string[];
};

export type SeedCategory = {
  slug: string;
  category: string;
  name: string;
  short_description: string;
  description: string;
  icon: string;
  subservices: SeedSubservice[];
};

const _k = (naira: number) => naira * 100;

export const SERVICE_SEED: SeedCategory[] = [
  // ─── 1. Mobile Mechanic ─────────────────────────────────────────────
  {
    slug: "mobile_mechanic",
    category: "mechanic",
    name: "Mobile Mechanic",
    short_description: "Certified mechanic at your location",
    description:
      "Skip the workshop wait. Maxton Autoz dispatches a certified mechanic to your home, office or roadside for diagnostics, repairs and routine maintenance using factory-spec parts.",
    icon: "wrench",
    subservices: [
      {
        slug: "mm_roadside_assistance",
        name: "Roadside Assistance",
        short_description: "On-the-spot help when you're stranded",
        description:
          "24/7 dispatch when you're stuck on the road. Our roadside crew arrives with everything needed for the most common emergencies and stays until you're moving safely again.",
        base_price_kobo: _k(15000),
        min_price_kobo: _k(10000),
        max_price_kobo: _k(35000),
        estimated_duration_min: 30,
        features: [
          "Battery Boost",
          "Flat Tire Assistance",
          "Fuel Delivery",
          "Minor Mechanical Repairs",
          "Vehicle Safety Check",
          "Emergency Troubleshooting",
        ],
      },
      {
        slug: "mm_vehicle_inspection",
        name: "Vehicle Inspection",
        short_description: "Full multi-point inspection",
        description:
          "A 60-point inspection covering brakes, suspension, fluids, electricals, tires and undercarriage. Get a written report you can share with insurance or a buyer.",
        base_price_kobo: _k(25000),
        min_price_kobo: _k(20000),
        max_price_kobo: _k(45000),
        estimated_duration_min: 60,
        features: ["Brake Inspection", "Suspension Check", "Fluid Levels", "Electrical Test", "Tire Wear Report", "Written Diagnosis"],
      },
      {
        slug: "mm_engine_diagnostics",
        name: "Engine Diagnostics",
        short_description: "OBD-II scan + expert analysis",
        description:
          "Computer scan of every ECU, decoded by a senior mechanic. We don't just read fault codes — we trace them to root cause and quote any required fix on the spot.",
        base_price_kobo: _k(20000),
        min_price_kobo: _k(15000),
        max_price_kobo: _k(35000),
        estimated_duration_min: 45,
        features: ["OBD-II Scan", "Live Data Read", "Fault Code Decode", "Root-Cause Trace", "Repair Quote Provided"],
      },
      {
        slug: "mm_brake_service",
        name: "Brake Service",
        short_description: "Pads, rotors and brake fluid",
        description:
          "Front or rear axle brake service. We use OEM-grade pads, machine or replace rotors as needed, and bleed fresh DOT 4 brake fluid.",
        base_price_kobo: _k(35000),
        min_price_kobo: _k(25000),
        max_price_kobo: _k(85000),
        estimated_duration_min: 90,
        features: ["Brake Pad Replacement", "Rotor Machining/Replacement", "Brake Fluid Flush", "Caliper Inspection", "Road Test"],
      },
      {
        slug: "mm_suspension_service",
        name: "Suspension Service",
        short_description: "Shocks, struts, ball joints",
        description:
          "Restore ride comfort and handling. We replace worn shocks, struts, ball joints and bushings — and check alignment after.",
        base_price_kobo: _k(45000),
        min_price_kobo: _k(30000),
        max_price_kobo: _k(120000),
        estimated_duration_min: 120,
        features: ["Shock/Strut Replacement", "Ball Joint Inspection", "Bushing Service", "Alignment Check", "Test Drive"],
      },
      {
        slug: "mm_oil_change",
        name: "Oil Change",
        short_description: "Engine oil + filter, factory grade",
        description:
          "Full synthetic or semi-synthetic engine oil change with new OEM filter. Includes a 10-point check of belts, hoses and other fluids.",
        base_price_kobo: _k(20000),
        min_price_kobo: _k(15000),
        max_price_kobo: _k(40000),
        estimated_duration_min: 40,
        features: ["Oil Drain & Refill", "OEM Filter Replacement", "10-Point Under-Hood Check", "Disposal Included"],
      },
      {
        slug: "mm_car_detailing",
        name: "Car Detailing",
        short_description: "Interior + exterior restoration",
        description:
          "Premium showroom-grade detailing. From a quick express wash to full ceramic coating — your car leaves smelling new and looking better than the day you bought it. Pricing scales by package and vehicle size.",
        base_price_kobo: _k(15000),
        min_price_kobo: _k(15000),
        max_price_kobo: _k(150000),
        estimated_duration_min: 180,
        features: [
          "Exterior Wash",
          "Interior Detailing",
          "Vacuum Cleaning",
          "Engine Bay Cleaning",
          "Wax Polish",
          "Ceramic Coating",
          "Leather Conditioning",
          "Dashboard Restoration",
        ],
      },
      {
        slug: "mm_fleet_maintenance",
        name: "Fleet Maintenance",
        short_description: "Scheduled service for company fleets",
        description:
          "Custom maintenance contracts for corporate fleets, logistics companies, ride-hailing vehicles, delivery vans and government fleets. We schedule preventive service, track parts and labour per VIN, and produce monthly utilisation reports. Pricing is bespoke per fleet size and SLA.",
        base_price_kobo: null,
        min_price_kobo: null,
        max_price_kobo: null,
        estimated_duration_min: null,
        custom_quote: true,
        features: [
          "Preventive Maintenance",
          "Scheduled Servicing",
          "Engine Diagnostics",
          "Repairs",
          "Vehicle Inspections",
          "Maintenance Reporting",
        ],
      },
      {
        slug: "mm_pre_purchase_inspection",
        name: "Pre-Purchase Inspection",
        short_description: "120+ point check before you buy",
        description:
          "Before you hand over the cash, let a senior mechanic verify the vehicle's true condition with our 120+ point inspection covering engine, transmission, suspension, chassis, accident history, electrical system, OBD computer scan, interior, exterior and a full test drive. Get a written verdict you can use to negotiate or walk away.",
        base_price_kobo: _k(40000),
        min_price_kobo: _k(40000),
        max_price_kobo: _k(80000),
        estimated_duration_min: 90,
        features: [
          "Engine",
          "Transmission",
          "Suspension",
          "Chassis",
          "Accident History",
          "Electrical System",
          "OBD Computer Scan",
          "Interior",
          "Exterior",
          "Test Drive",
        ],
      },
      {
        slug: "mm_auto_consulting",
        name: "Auto Consulting",
        short_description: "Expert advice before you spend",
        description:
          "Talk to a senior automotive advisor before you commit. Whether you're buying, importing, repairing, insuring or planning fleet maintenance — we'll save you from costly mistakes with an unbiased professional opinion.",
        base_price_kobo: _k(15000),
        min_price_kobo: _k(15000),
        max_price_kobo: _k(50000),
        estimated_duration_min: 60,
        features: [
          "Vehicle Buying Advice",
          "Vehicle Import Consultation",
          "Insurance Consultation",
          "Repair Consultation",
          "Fleet Management Consultation",
          "Maintenance Planning",
        ],
      },
    ],
  },

  // ─── 2. Light Duty Tow ──────────────────────────────────────────────
  {
    slug: "light_duty_tow",
    category: "tow",
    name: "Light Duty Tow",
    short_description: "Recovery for sedans, SUVs and bikes",
    description:
      "Reliable local recovery across Lagos, Abuja and Port Harcourt. Wheel-lift or flatbed dispatch, insurance documentation, and live GPS tracking. Pricing scales with vehicle class and distance.",
    icon: "truck",
    subservices: [
      {
        slug: "ldt_sedan_tow",
        name: "Sedan Tow",
        short_description: "Corolla, Camry, Civic, Rio, Accent",
        description:
          "Wheel-lift or flatbed tow for sedans within Lagos / Abuja / Port Harcourt. Suitable vehicles: Toyota Corolla, Toyota Camry, Honda Civic, Kia Rio, Hyundai Accent, Honda Accord, Nissan Sentra, Mazda 3.",
        base_price_kobo: _k(45000),
        min_price_kobo: _k(35000),
        max_price_kobo: _k(85000),
        estimated_duration_min: 35,
        features: [
          "Fits: Corolla, Camry, Civic, Accord, Rio, Accent, Sentra, Mazda 3",
          "Base: Within 10km of pickup",
          "+₦3,500/km after 10km",
          "Inter-State: Custom quote",
          "Wheel-Lift or Flatbed",
          "Insurance Documentation Provided",
          "Vehicle Strap Protection",
          "Real-Time GPS Tracking",
          "Coverage: Lagos, Abuja, Port Harcourt",
        ],
      },
      {
        slug: "ldt_suv_tow",
        name: "SUV Tow",
        short_description: "Highlander, CR-V, RX, Prado, Escape",
        description:
          "Heavier wheel-lift or flatbed truck for compact and full-size SUVs. Suitable vehicles: Toyota Highlander, Honda CR-V, Lexus RX, Toyota Prado, Toyota RAV4, Ford Escape, Hyundai Tucson, Kia Sportage.",
        base_price_kobo: _k(65000),
        min_price_kobo: _k(50000),
        max_price_kobo: _k(130000),
        estimated_duration_min: 40,
        features: [
          "Fits: Highlander, CR-V, RX350, Prado, RAV4, Escape, Tucson, Sportage",
          "AWD-Safe Equipment (Flatbed for 4x4)",
          "Base: Within 10km of pickup",
          "+₦4,500/km after 10km",
          "Inter-State: Custom quote",
          "Insurance Documentation Provided",
          "Real-Time GPS Tracking",
          "Coverage: Lagos, Abuja, Port Harcourt",
        ],
      },
      {
        slug: "ldt_pickup_tow",
        name: "Pickup Truck Tow",
        short_description: "Hilux, Ranger, L200, Navara",
        description:
          "Tow service for light pickup trucks. Suitable vehicles: Toyota Hilux, Ford Ranger, Mitsubishi L200, Nissan Navara, Isuzu D-Max, Toyota Tacoma.",
        base_price_kobo: _k(70000),
        min_price_kobo: _k(55000),
        max_price_kobo: _k(140000),
        estimated_duration_min: 40,
        features: [
          "Fits: Hilux, Ranger, L200, Navara, D-Max, Tacoma",
          "Flatbed Recommended for 4x4",
          "Base: Within 10km of pickup",
          "+₦5,000/km after 10km",
          "Inter-State: Custom quote",
          "Insurance Documentation Provided",
          "Real-Time GPS Tracking",
        ],
      },
      {
        slug: "ldt_motorcycle_tow",
        name: "Motorcycle / Okada Recovery",
        short_description: "Bikes, dirt bikes, dispatch motorcycles",
        description:
          "Specialised mini-flatbed recovery for motorcycles. Suitable for dispatch riders, leisure bikes and dirt bikes. Suitable models: Bajaj, Qlink, Sym, Honda CG, Yamaha YBR, BMW GS, Royal Enfield.",
        base_price_kobo: _k(20000),
        min_price_kobo: _k(15000),
        max_price_kobo: _k(45000),
        estimated_duration_min: 30,
        features: [
          "Mini Flatbed Truck",
          "Bike Strap Protection",
          "Base: Within 10km of pickup",
          "+₦2,500/km after 10km",
          "Suitable: Bajaj, Qlink, Sym, Honda CG, Yamaha, BMW GS",
          "Real-Time GPS Tracking",
        ],
      },
    ],
  },

  // ─── 3. Heavy Duty Tow ──────────────────────────────────────────────
  {
    slug: "heavy_duty_tow",
    category: "tow",
    name: "Heavy Duty Tow",
    short_description: "Trucks, buses, trailers and equipment",
    description:
      "Commercial-grade recovery for trucks, buses, trailers and construction equipment. We dispatch wreckers and low-loaders inter-state with cargo logistics support. All vehicles fully insured.",
    icon: "truck",
    subservices: [
      {
        slug: "hdt_truck_tow",
        name: "Light Truck Tow",
        short_description: "Canter, NPR, Tata 1109, Iveco Daily",
        description:
          "Wrecker-equipped tow for light commercial trucks (3-7 tons). Suitable vehicles: Mitsubishi Canter, Isuzu NPR, Tata 1109, Iveco Daily, Hino 300, JAC N-Series.",
        base_price_kobo: _k(180000),
        min_price_kobo: _k(120000),
        max_price_kobo: _k(350000),
        estimated_duration_min: 60,
        features: [
          "Fits: Canter, NPR, Tata 1109, Iveco Daily, Hino 300, JAC N",
          "Capacity: Up to 7 tons GVW",
          "Wrecker Equipment",
          "Base: Within 25km of pickup",
          "+₦8,000/km after 25km",
          "Inter-State Capable",
          "Insurance Documentation Provided",
          "Heavy-Cargo Trained Crew",
        ],
      },
      {
        slug: "hdt_bus_tow",
        name: "Bus / Coach Tow",
        short_description: "Hiace, Coaster, Luxury Coach",
        description:
          "Specialised heavy tow for passenger buses. Suitable vehicles: Toyota Hiace, Toyota Coaster, Mercedes Marcopolo Coach, Volvo / Higer / Yutong Luxury Coach, Mitsubishi Rosa.",
        base_price_kobo: _k(220000),
        min_price_kobo: _k(140000),
        max_price_kobo: _k(450000),
        estimated_duration_min: 70,
        features: [
          "Fits: Hiace, Coaster, Marcopolo, Higer, Yutong, Rosa",
          "Coach-Grade Wrecker Equipment",
          "Passenger Logistics Support (Alt Transport)",
          "Base: Within 25km of pickup",
          "+₦9,000/km after 25km",
          "Inter-State Capable",
          "Insurance Accepted",
        ],
      },
      {
        slug: "hdt_heavy_truck_tow",
        name: "Heavy Truck / Trailer Tow",
        short_description: "Tractor head, container truck, tipper",
        description:
          "Low-loader recovery for heavy trucks and trailers (10+ tons). Suitable vehicles: MAN tractor head, DAF XF, Mack tipper, Sino Howo, Mercedes Actros, Scania R-Series, 40ft container articulated truck.",
        base_price_kobo: _k(450000),
        min_price_kobo: _k(300000),
        max_price_kobo: _k(900000),
        estimated_duration_min: 120,
        features: [
          "Fits: MAN, DAF, Mack, Howo, Actros, Scania, Articulated Truck",
          "Capacity: 10-40 tons",
          "Low-Loader / Multi-Axle Trailer",
          "Custom Quote Per Distance",
          "Inter-State + Cross-Border Capable",
          "Police Escort Coordination",
          "Insurance & Manifest Documentation",
        ],
      },
      {
        slug: "hdt_construction_equipment",
        name: "Construction Equipment Hauling",
        short_description: "Excavator, bulldozer, crane, forklift",
        description:
          "Low-loader and multi-axle hauling for construction equipment. Suitable equipment: CAT Excavator, Komatsu Bulldozer, Mobile Crane, JCB Backhoe, Forklift, Concrete Mixer.",
        base_price_kobo: null,
        min_price_kobo: null,
        max_price_kobo: null,
        estimated_duration_min: null,
        custom_quote: true,
        features: [
          "Equipment: Excavator, Bulldozer, Crane, JCB, Forklift, Mixer",
          "Low-Loader Trailer",
          "Loading Ramp & Tie-Down",
          "Permit Coordination",
          "Inter-State Capable",
          "Custom Quote Required",
        ],
      },
    ],
  },

  // ─── 4. Tire Change ─────────────────────────────────────────────────
  {
    slug: "tire_change",
    category: "tire",
    name: "Tire Change",
    short_description: "Mobile tire change by exact size — 10 sizes in stock",
    description:
      "Maxton dispatches a tire technician to your location with the exact tire size for your vehicle. We carry the 10 most common Nigerian-market sizes, multi-brand stock, and same-day mounting. Pick your tire size to see pricing, suitable vehicles, popular brands and add-on services.",
    icon: "circle",
    subservices: [
      {
        slug: "tc_175_65_r14",
        name: "175/65R14",
        short_description: "Picanto, Spark, Yaris, i10",
        description:
          "175/65R14 mobile tire change for compact city cars and hatchbacks. We dispatch with multi-brand stock, mount on-site, balance and dispose of the old tire. Suitable vehicles: Kia Picanto, Chevrolet Spark, Toyota Yaris, Hyundai i10, Daewoo Matiz.",
        base_price_kobo: _k(35000),
        min_price_kobo: _k(28000),
        max_price_kobo: _k(55000),
        estimated_duration_min: 25,
        features: [
          "Fits: Kia Picanto, Chevrolet Spark, Toyota Yaris, Hyundai i10, Daewoo Matiz",
          "Brands: Dunlop, Michelin, Maxxis, Westlake, Linglong",
          "Add-on: Wheel Balancing (+₦3,000)",
          "Add-on: Valve Replacement (+₦1,500)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
          "Free Pressure Check",
        ],
      },
      {
        slug: "tc_185_70_r14",
        name: "185/70R14",
        short_description: "Older Corolla, Sunny, Civic (1996-2008)",
        description:
          "185/70R14 tires for older compact and mid-size sedans common on Nigerian roads. Suitable vehicles: Toyota Corolla (1996-2008), Nissan Sunny, Honda Civic (older), Mitsubishi Lancer, Peugeot 306.",
        base_price_kobo: _k(38000),
        min_price_kobo: _k(30000),
        max_price_kobo: _k(60000),
        estimated_duration_min: 25,
        features: [
          "Fits: Toyota Corolla (1996-2008), Nissan Sunny, Honda Civic (older), Mitsubishi Lancer, Peugeot 306",
          "Brands: Dunlop, Michelin, Maxxis, Westlake, Goodyear",
          "Add-on: Wheel Balancing (+₦3,000)",
          "Add-on: Valve Replacement (+₦1,500)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_185_65_r15",
        name: "185/65R15",
        short_description: "Corolla, Rio, Cerato, Vios",
        description:
          "185/65R15 tires — the most common sedan size in Nigeria. Suitable vehicles: Toyota Corolla (2009-2018), Kia Rio, Kia Cerato, Toyota Vios, Hyundai Accent, Mazda 3.",
        base_price_kobo: _k(45000),
        min_price_kobo: _k(35000),
        max_price_kobo: _k(80000),
        estimated_duration_min: 25,
        features: [
          "Fits: Toyota Corolla (2009-2018), Kia Rio, Kia Cerato, Toyota Vios, Hyundai Accent, Mazda 3",
          "Brands: Dunlop, Michelin, Bridgestone, Goodyear, Pirelli, Hankook",
          "Add-on: Wheel Balancing (+₦3,000)",
          "Add-on: Wheel Alignment (+₦12,000)",
          "Add-on: Valve Replacement (+₦1,500)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_195_65_r15",
        name: "195/65R15",
        short_description: "Civic, Sentra, Elantra",
        description:
          "195/65R15 tires for mid-size sedans. Suitable vehicles: Honda Civic, Nissan Sentra, Hyundai Elantra, Toyota Avensis, VW Golf, Mazda 3.",
        base_price_kobo: _k(48000),
        min_price_kobo: _k(38000),
        max_price_kobo: _k(85000),
        estimated_duration_min: 25,
        features: [
          "Fits: Honda Civic, Nissan Sentra, Hyundai Elantra, Toyota Avensis, VW Golf, Mazda 3",
          "Brands: Dunlop, Michelin, Bridgestone, Goodyear, Pirelli, Hankook",
          "Add-on: Wheel Balancing (+₦3,000)",
          "Add-on: Wheel Alignment (+₦12,000)",
          "Add-on: Valve Replacement (+₦1,500)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_205_55_r16",
        name: "205/55R16",
        short_description: "Camry, Accord, Sonata, Optima",
        description:
          "205/55R16 tires for executive sedans. Suitable vehicles: Toyota Camry, Honda Accord, Hyundai Sonata, Kia Optima, Mazda 6, Nissan Altima.",
        base_price_kobo: _k(58000),
        min_price_kobo: _k(45000),
        max_price_kobo: _k(110000),
        estimated_duration_min: 30,
        features: [
          "Fits: Toyota Camry, Honda Accord, Hyundai Sonata, Kia Optima, Mazda 6, Nissan Altima",
          "Brands: Dunlop, Michelin, Bridgestone, Goodyear, Pirelli, Continental",
          "Add-on: Wheel Balancing (+₦4,000)",
          "Add-on: Wheel Alignment (+₦15,000)",
          "Add-on: Valve Replacement (+₦2,000)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_215_65_r16",
        name: "215/65R16",
        short_description: "RAV4, CR-V, Tucson, Sportage",
        description:
          "215/65R16 tires for compact crossovers and small SUVs. Suitable vehicles: Toyota RAV4 (older), Honda CR-V (older), Hyundai Tucson, Kia Sportage, Mitsubishi Outlander.",
        base_price_kobo: _k(65000),
        min_price_kobo: _k(50000),
        max_price_kobo: _k(120000),
        estimated_duration_min: 30,
        features: [
          "Fits: Toyota RAV4 (older), Honda CR-V (older), Hyundai Tucson, Kia Sportage, Mitsubishi Outlander",
          "Brands: Dunlop, Michelin, Bridgestone, Goodyear, Pirelli, Continental, Yokohama",
          "Add-on: Wheel Balancing (+₦4,000)",
          "Add-on: Wheel Alignment (+₦15,000)",
          "Add-on: Valve Replacement (+₦2,000)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_215_55_r17",
        name: "215/55R17",
        short_description: "Lexus IS, Camry XSE, Mazda 6",
        description:
          "215/55R17 tires for performance sedans and executive saloons. Suitable vehicles: Lexus IS, Toyota Camry XSE/XLE (2018+), Mazda 6, Hyundai Sonata Sport, Mercedes C-Class.",
        base_price_kobo: _k(75000),
        min_price_kobo: _k(58000),
        max_price_kobo: _k(150000),
        estimated_duration_min: 30,
        features: [
          "Fits: Lexus IS, Toyota Camry XSE/XLE (2018+), Mazda 6, Hyundai Sonata Sport, Mercedes C-Class",
          "Brands: Michelin, Bridgestone, Goodyear, Pirelli, Continental, Yokohama, Hankook",
          "Add-on: Wheel Balancing (+₦4,500)",
          "Add-on: Wheel Alignment (+₦18,000)",
          "Add-on: Valve Replacement (+₦2,500)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_225_65_r17",
        name: "225/65R17",
        short_description: "Highlander, RX350, Murano, Pilot",
        description:
          "225/65R17 tires for mid-size and full-size SUVs. Suitable vehicles: Toyota Highlander, Lexus RX350, Nissan Murano, Honda Pilot, Ford Edge, Hyundai Santa Fe.",
        base_price_kobo: _k(85000),
        min_price_kobo: _k(65000),
        max_price_kobo: _k(170000),
        estimated_duration_min: 30,
        features: [
          "Fits: Toyota Highlander, Lexus RX350, Nissan Murano, Honda Pilot, Ford Edge, Hyundai Santa Fe",
          "Brands: Michelin, Bridgestone, Goodyear, Pirelli, Continental, Yokohama, Dunlop",
          "Add-on: Wheel Balancing (+₦5,000)",
          "Add-on: Wheel Alignment (+₦18,000)",
          "Add-on: Valve Replacement (+₦2,500)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_235_55_r18",
        name: "235/55R18",
        short_description: "Lexus RX350 (newer), Prado, Q5",
        description:
          "235/55R18 tires for luxury SUVs and performance crossovers. Suitable vehicles: Lexus RX350 (2016+), Toyota Prado (newer), Audi Q5, BMW X3, Mercedes GLC, Range Rover Evoque.",
        base_price_kobo: _k(115000),
        min_price_kobo: _k(85000),
        max_price_kobo: _k(220000),
        estimated_duration_min: 35,
        features: [
          "Fits: Lexus RX350 (2016+), Toyota Prado (newer), Audi Q5, BMW X3, Mercedes GLC, Range Rover Evoque",
          "Brands: Michelin, Bridgestone, Goodyear, Pirelli, Continental, Yokohama, Dunlop, Hankook",
          "Add-on: Wheel Balancing (+₦5,500)",
          "Add-on: Wheel Alignment (+₦22,000)",
          "Add-on: Valve Replacement (+₦3,000)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
          "Run-Flat Options Available",
        ],
      },
      {
        slug: "tc_265_65_r17",
        name: "265/65R17",
        short_description: "Hilux, Ranger, Tacoma, Navara",
        description:
          "265/65R17 all-terrain and highway tires for pickup trucks and rugged SUVs. Suitable vehicles: Toyota Hilux, Ford Ranger, Toyota Tacoma, Nissan Navara, Isuzu D-Max, Mitsubishi L200, Toyota Prado (older).",
        base_price_kobo: _k(105000),
        min_price_kobo: _k(75000),
        max_price_kobo: _k(200000),
        estimated_duration_min: 35,
        features: [
          "Fits: Toyota Hilux, Ford Ranger, Toyota Tacoma, Nissan Navara, Isuzu D-Max, Mitsubishi L200, Toyota Prado (older)",
          "Brands: Dunlop, Michelin, BFGoodrich, Goodyear, Yokohama, Maxxis, Westlake",
          "All-Terrain (AT) and Highway (HT) Options",
          "Add-on: Wheel Balancing (+₦5,000)",
          "Add-on: Wheel Alignment (+₦20,000)",
          "Add-on: Valve Replacement (+₦3,000)",
          "Add-on: Old Tire Disposal (Free)",
          "On-Site Mobile Mounting",
        ],
      },
      {
        slug: "tc_wheel_balancing",
        name: "Wheel Balancing (4 Wheels)",
        short_description: "Eliminate wobble at highway speed",
        description:
          "Computer wheel balancing on all four wheels using lead-free clip-on weights. Recommended every 10,000 km or after every tire change.",
        base_price_kobo: _k(12000),
        min_price_kobo: _k(8000),
        max_price_kobo: _k(20000),
        estimated_duration_min: 30,
        features: ["4-Wheel Computer Balancing", "Lead-Free Weights", "Pressure Top-Up Included", "Mobile or Workshop"],
      },
      {
        slug: "tc_wheel_alignment",
        name: "Wheel Alignment (4 Wheel)",
        short_description: "Stop premature tire wear",
        description:
          "Four-wheel laser alignment to manufacturer spec — corrects toe, camber and caster. Includes road test and before/after report.",
        base_price_kobo: _k(18000),
        min_price_kobo: _k(12000),
        max_price_kobo: _k(35000),
        estimated_duration_min: 45,
        features: ["4-Wheel Laser Alignment", "Toe / Camber / Caster Adjustment", "Before/After Report", "Test Drive Included"],
      },
      {
        slug: "tc_tire_rotation",
        name: "Tire Rotation",
        short_description: "Even out wear, extend tire life",
        description:
          "Rotate tires in the factory-recommended pattern, check pressures and re-torque lug nuts. Recommended every 8,000-10,000 km.",
        base_price_kobo: _k(6000),
        min_price_kobo: _k(4000),
        max_price_kobo: _k(12000),
        estimated_duration_min: 25,
        features: ["Factory Rotation Pattern", "Torque-Spec Lug Nuts", "Pressure Top-Up", "Tread-Depth Report"],
      },
      {
        slug: "tc_valve_replacement",
        name: "Valve Replacement",
        short_description: "Stop slow leaks at the valve",
        description:
          "Replace rubber or TPMS valve stems and re-seat the tire bead. Includes free pressure check on all four.",
        base_price_kobo: _k(3500),
        min_price_kobo: _k(2000),
        max_price_kobo: _k(10000),
        estimated_duration_min: 20,
        features: ["Rubber or TPMS Valves", "Bead Re-Seat", "Pressure Check (All 4)", "Mobile Service"],
      },
    ],
  },

  // ─── 5. Battery Boost / Battery Replacement ─────────────────────────
  {
    slug: "battery_service",
    category: "battery",
    name: "Battery Boost / Battery Replacement",
    short_description: "Jump, test, replace — anywhere, any size",
    description:
      "Mobile battery service across Nigeria. Pick by Ampere-Hour (Ah) capacity for the right OEM-spec replacement, or call us for a roadside boost. All batteries come with a 12-24 month warranty.",
    icon: "battery-charging",
    subservices: [
      {
        slug: "bs_boost",
        name: "Battery Boost (Jump Start)",
        short_description: "Dead battery? We'll jump it on the spot.",
        description:
          "Mobile jump-start service anywhere in Lagos, Abuja or Port Harcourt. Includes a free CCA + multi-meter health test so you know if you need a replacement.",
        base_price_kobo: _k(7000),
        min_price_kobo: _k(5000),
        max_price_kobo: _k(15000),
        estimated_duration_min: 15,
        features: [
          "Boost + Crank Test",
          "Multi-Meter Health Read",
          "CCA Test Included",
          "Replacement Advice",
          "Free Top-Up Within 7 Days",
          "24/7 Dispatch",
        ],
      },
      {
        slug: "bs_45ah",
        name: "45Ah Battery Replacement",
        short_description: "Picanto, Spark, Yaris, i10, Matiz",
        description:
          "Maintenance-free 45Ah replacement battery for city cars. Suitable vehicles: Kia Picanto, Chevrolet Spark, Toyota Yaris, Hyundai i10, Daewoo Matiz. Comes with 12-month warranty.",
        base_price_kobo: _k(38000),
        min_price_kobo: _k(28000),
        max_price_kobo: _k(55000),
        estimated_duration_min: 30,
        features: [
          "Fits: Picanto, Spark, Yaris, i10, Matiz",
          "Brands: Exide, Bosch, Saclux, Tudor, Solite",
          "Maintenance-Free Sealed",
          "12-Month Warranty",
          "Free CCA Health Test",
          "Mobile Installation",
          "Old Battery Pickup (Free)",
        ],
      },
      {
        slug: "bs_60ah",
        name: "60Ah Battery Replacement",
        short_description: "Corolla, Civic, Rio, Vios, Cerato",
        description:
          "60Ah maintenance-free battery for mid-size sedans. Suitable vehicles: Toyota Corolla, Honda Civic, Kia Rio, Toyota Vios, Kia Cerato, Mazda 3, Hyundai Accent.",
        base_price_kobo: _k(48000),
        min_price_kobo: _k(38000),
        max_price_kobo: _k(75000),
        estimated_duration_min: 30,
        features: [
          "Fits: Corolla, Civic, Rio, Vios, Cerato, Mazda 3, Accent",
          "Brands: Exide, Bosch, Varta, Yuasa, Solite",
          "Maintenance-Free Sealed",
          "18-Month Warranty",
          "Free CCA Health Test",
          "Mobile Installation",
          "Old Battery Pickup (Free)",
        ],
      },
      {
        slug: "bs_70ah",
        name: "70Ah Battery Replacement",
        short_description: "Camry, Accord, CR-V, RAV4, Sonata",
        description:
          "70Ah battery for executive sedans and compact SUVs. Suitable vehicles: Toyota Camry, Honda Accord, Honda CR-V, Toyota RAV4, Hyundai Sonata, Lexus IS, Nissan Altima.",
        base_price_kobo: _k(58000),
        min_price_kobo: _k(45000),
        max_price_kobo: _k(95000),
        estimated_duration_min: 35,
        features: [
          "Fits: Camry, Accord, CR-V, RAV4, Sonata, Lexus IS, Altima",
          "Brands: Exide, Bosch, Varta, Yuasa, Optima, AC Delco",
          "Maintenance-Free Sealed",
          "18-Month Warranty",
          "Free CCA + Alternator Test",
          "Mobile Installation",
          "Old Battery Pickup (Free)",
        ],
      },
      {
        slug: "bs_75ah",
        name: "75Ah Battery Replacement",
        short_description: "Highlander, RX350, Murano, Pilot",
        description:
          "75Ah battery for mid-size SUVs. Suitable vehicles: Toyota Highlander, Lexus RX350, Nissan Murano, Honda Pilot, Ford Edge, Hyundai Santa Fe.",
        base_price_kobo: _k(70000),
        min_price_kobo: _k(55000),
        max_price_kobo: _k(110000),
        estimated_duration_min: 35,
        features: [
          "Fits: Highlander, RX350, Murano, Pilot, Edge, Santa Fe",
          "Brands: Exide, Bosch, Varta, Yuasa, Optima, AC Delco",
          "Maintenance-Free Sealed",
          "18-Month Warranty",
          "Free CCA + Alternator Test",
          "Mobile Installation",
          "Old Battery Pickup (Free)",
        ],
      },
      {
        slug: "bs_100ah",
        name: "100Ah Battery Replacement",
        short_description: "Prado, Hilux, Ranger, Land Cruiser",
        description:
          "100Ah heavy-duty battery for full-size SUVs and pickup trucks. Suitable vehicles: Toyota Prado, Toyota Land Cruiser, Toyota Hilux, Ford Ranger, Toyota Sequoia, Nissan Patrol, Ford Expedition.",
        base_price_kobo: _k(95000),
        min_price_kobo: _k(75000),
        max_price_kobo: _k(150000),
        estimated_duration_min: 40,
        features: [
          "Fits: Prado, Land Cruiser, Hilux, Ranger, Sequoia, Patrol, Expedition",
          "Brands: Exide, Bosch, Varta, Optima, AC Delco, Trojan",
          "Heavy-Duty Maintenance-Free",
          "24-Month Warranty",
          "Free CCA + Alternator + Charging Test",
          "Mobile Installation",
          "Old Battery Pickup (Free)",
        ],
      },
      {
        slug: "bs_truck_150ah",
        name: "150Ah+ Truck Battery",
        short_description: "Canter, NPR, Iveco, Hino",
        description:
          "Heavy-duty 150-200Ah battery for commercial trucks and buses. Suitable vehicles: Mitsubishi Canter, Isuzu NPR, Iveco Daily, Hino 300, Toyota Hiace (Diesel), Coaster Bus.",
        base_price_kobo: _k(160000),
        min_price_kobo: _k(120000),
        max_price_kobo: _k(280000),
        estimated_duration_min: 45,
        features: [
          "Fits: Canter, NPR, Iveco Daily, Hino 300, Hiace Diesel, Coaster",
          "Brands: Exide, Bosch, Varta, Trojan, Optima",
          "Heavy Commercial Grade",
          "24-Month Warranty",
          "Mobile Installation",
          "Old Battery Pickup (Free)",
        ],
      },
      {
        slug: "bs_test",
        name: "Battery + Charging System Test",
        short_description: "CCA, alternator, parasitic draw",
        description:
          "Full diagnostic of the battery and charging system. We test cold-cranking amps, internal resistance, alternator output and parasitic current draw. Written report included.",
        base_price_kobo: _k(8000),
        min_price_kobo: _k(5000),
        max_price_kobo: _k(15000),
        estimated_duration_min: 25,
        features: [
          "CCA Test",
          "Internal Resistance",
          "Alternator Output (Load Test)",
          "Parasitic Draw Check",
          "Belt & Wiring Inspection",
          "Written Report",
        ],
      },
    ],
  },

  // ─── 6. Car Rental Fleet ────────────────────────────────────────────
  {
    slug: "car_rental_fleet",
    category: "rental",
    name: "Car Rental Fleet",
    short_description: "Daily, weekly, monthly — sedan to luxury",
    description:
      "Rent a clean, insured Maxton fleet vehicle by the day, week or month. All rentals include airport pickup option, 24/7 roadside assistance, and full comprehensive insurance. Self-drive or chauffeured.",
    icon: "car",
    subservices: [
      {
        slug: "cr_sedan",
        name: "Sedan Rentals",
        short_description: "Corolla, Camry, Accord, Rio, Elantra",
        description:
          "Comfortable sedans for business meetings or city trips. Suitable vehicles: Toyota Corolla, Toyota Camry, Honda Accord, Kia Rio, Hyundai Elantra, Honda Civic, Toyota Vios.",
        base_price_kobo: _k(25000),
        min_price_kobo: _k(20000),
        max_price_kobo: _k(45000),
        weekly_price_kobo: _k(160000),
        monthly_price_kobo: _k(600000),
        estimated_duration_min: 60,
        features: [
          "Models: Corolla, Camry, Accord, Rio, Elantra, Civic, Vios",
          "Daily: ₦20,000-45,000",
          "Weekly: ₦160,000 (save ~10%)",
          "Monthly: ₦600,000 (save ~25%)",
          "Self-Drive or +Chauffeur (₦15,000/day)",
          "Full Comprehensive Insurance",
          "Airport Pickup Available",
          "200km/day Free Mileage",
          "24/7 Roadside Assistance",
        ],
      },
      {
        slug: "cr_suv",
        name: "SUV Rentals",
        short_description: "Prado, Highlander, RX, CR-V, Explorer",
        description:
          "Family and executive SUVs. Suitable vehicles: Toyota Prado, Toyota Highlander, Lexus RX350, Honda CR-V, Ford Explorer, Hyundai Santa Fe, Nissan Murano.",
        base_price_kobo: _k(50000),
        min_price_kobo: _k(40000),
        max_price_kobo: _k(85000),
        weekly_price_kobo: _k(320000),
        monthly_price_kobo: _k(1200000),
        estimated_duration_min: 60,
        features: [
          "Models: Prado, Highlander, RX350, CR-V, Explorer, Santa Fe, Murano",
          "Daily: ₦40,000-85,000",
          "Weekly: ₦320,000 (save ~10%)",
          "Monthly: ₦1,200,000 (save ~25%)",
          "Self-Drive or +Chauffeur (₦20,000/day)",
          "Full Comprehensive Insurance",
          "Airport Pickup Available",
          "250km/day Free Mileage",
          "24/7 Roadside Assistance",
        ],
      },
      {
        slug: "cr_pickup",
        name: "Pickup / Truck Rentals",
        short_description: "Hilux, Ranger, L200, Navara, D-Max",
        description:
          "Workhorse pickups for cargo, off-road, or job sites. Suitable vehicles: Toyota Hilux, Ford Ranger, Mitsubishi L200, Nissan Navara, Isuzu D-Max, Toyota Tacoma.",
        base_price_kobo: _k(45000),
        min_price_kobo: _k(35000),
        max_price_kobo: _k(75000),
        weekly_price_kobo: _k(280000),
        monthly_price_kobo: _k(1050000),
        estimated_duration_min: 60,
        features: [
          "Models: Hilux, Ranger, L200, Navara, D-Max, Tacoma",
          "Daily: ₦35,000-75,000",
          "Weekly: ₦280,000 (save ~10%)",
          "Monthly: ₦1,050,000 (save ~25%)",
          "Self-Drive or +Chauffeur (₦18,000/day)",
          "Full Comprehensive Insurance",
          "Cargo Net Included",
          "300km/day Free Mileage",
          "Off-Road Capable",
        ],
      },
      {
        slug: "cr_luxury",
        name: "Luxury Rentals",
        short_description: "LX570, GLE, Range Rover, S-Class",
        description:
          "Premium and luxury fleet for VIP events, weddings and high-profile travel. Suitable vehicles: Lexus LX570, Mercedes-Benz GLE, Range Rover Vogue, Mercedes S-Class, BMW 7-Series, Toyota Land Cruiser VXR.",
        base_price_kobo: _k(150000),
        min_price_kobo: _k(120000),
        max_price_kobo: _k(350000),
        weekly_price_kobo: _k(950000),
        monthly_price_kobo: _k(3500000),
        estimated_duration_min: 90,
        features: [
          "Models: LX570, GLE, Range Rover, S-Class, BMW 7, Land Cruiser VXR",
          "Daily: ₦120,000-350,000",
          "Weekly: ₦950,000 (save ~10%)",
          "Monthly: ₦3,500,000 (save ~25%)",
          "Professional Chauffeur Included",
          "Full Comprehensive Insurance + GIT",
          "Airport Meet & Greet",
          "Bottled Water + Wi-Fi On Board",
          "VIP Event-Ready",
        ],
      },
      {
        slug: "cr_van_bus",
        name: "Van / Bus Rentals",
        short_description: "Hiace, Coaster, Sienna, Quantum",
        description:
          "Passenger vans and buses for group travel, corporate transfers and weddings. Suitable vehicles: Toyota Hiace (14-18 seater), Toyota Coaster (28-30 seater), Toyota Sienna (7 seater), Toyota Quantum, Mercedes Sprinter.",
        base_price_kobo: _k(70000),
        min_price_kobo: _k(50000),
        max_price_kobo: _k(180000),
        weekly_price_kobo: _k(420000),
        monthly_price_kobo: _k(1600000),
        estimated_duration_min: 90,
        features: [
          "Models: Hiace, Coaster, Sienna, Quantum, Sprinter",
          "Capacity: 7-30 Seater",
          "Daily: ₦50,000-180,000",
          "Weekly: ₦420,000 (save ~10%)",
          "Monthly: ₦1,600,000 (save ~25%)",
          "Professional Driver Included",
          "Full Comprehensive Insurance",
          "Inter-State Capable",
          "Wedding / Corporate / Group Travel",
        ],
      },
      {
        slug: "cr_long_term_lease",
        name: "Long-Term Corporate Lease",
        short_description: "3-12+ month fleet contracts",
        description:
          "Long-term lease arrangements for corporates, embassies, expats and NGOs. Includes scheduled maintenance, replacement vehicle SLA, driver pool, and monthly utilisation reports. Pricing bespoke per fleet size, vehicle class, and SLA tier.",
        base_price_kobo: null,
        min_price_kobo: null,
        max_price_kobo: null,
        estimated_duration_min: null,
        custom_quote: true,
        features: [
          "Minimum 3-Month Term",
          "Scheduled Maintenance Included",
          "Replacement Vehicle SLA",
          "Optional Driver Pool",
          "Monthly Utilisation Reports",
          "Corporate Invoicing",
          "Embassy / NGO / Expat Discounts",
          "Custom Quote Required",
        ],
      },
    ],
  },
];

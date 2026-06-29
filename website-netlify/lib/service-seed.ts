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
    short_description: "Tow service for sedans and SUVs",
    description: "Reliable local recovery for passenger cars and family SUVs. Flatbed available on request.",
    icon: "truck",
    subservices: [
      {
        slug: "ldt_sedan_tow",
        name: "Sedan Tow",
        short_description: "Toyota Corolla, Camry, Civic, etc.",
        description:
          "Wheel-lift or flatbed tow for sedans. Examples: Toyota Corolla, Toyota Camry, Honda Civic, Kia Rio, Hyundai Accent.",
        base_price_kobo: _k(45000),
        min_price_kobo: _k(35000),
        max_price_kobo: _k(60000),
        estimated_duration_min: 35,
        features: ["Lagos Mainland Coverage", "Insurance Documentation", "Vehicle Strap Protection", "Real-Time Tracking"],
      },
      {
        slug: "ldt_suv_tow",
        name: "SUV Tow",
        short_description: "Toyota Highlander, RX, Prado, etc.",
        description:
          "Heavier wheel-lift tow truck for compact and full-size SUVs. Examples: Toyota Highlander, Honda CR-V, Lexus RX, Toyota Prado, Ford Escape.",
        base_price_kobo: _k(65000),
        min_price_kobo: _k(50000),
        max_price_kobo: _k(90000),
        estimated_duration_min: 40,
        features: ["AWD-Safe Equipment", "Lagos Mainland + Island", "Insurance Documentation", "Real-Time Tracking"],
      },
    ],
  },

  // ─── 3. Heavy Duty Tow ──────────────────────────────────────────────
  {
    slug: "heavy_duty_tow",
    category: "tow",
    name: "Heavy Duty Tow",
    short_description: "Trucks and buses",
    description: "Commercial-grade tow for trucks, buses and large utility vehicles.",
    icon: "truck",
    subservices: [
      {
        slug: "hdt_truck_tow",
        name: "Truck Tow",
        short_description: "Canter, NPR, Tata, Iveco",
        description:
          "Wrecker-equipped truck tow. Examples: Mitsubishi Canter, Isuzu NPR, Tata Truck, Iveco Truck.",
        base_price_kobo: _k(180000),
        min_price_kobo: _k(120000),
        max_price_kobo: _k(250000),
        estimated_duration_min: 60,
        features: ["Wrecker Equipment", "Inter-State Capable", "Heavy-Cargo Trained Crew", "Insurance Accepted"],
      },
      {
        slug: "hdt_bus_tow",
        name: "Bus Tow",
        short_description: "Hiace, Coaster, Luxury Coach",
        description:
          "Specialised heavy tow for passenger buses. Examples: Toyota Hiace, Coaster Bus, Luxury Coach.",
        base_price_kobo: _k(180000),
        min_price_kobo: _k(100000),
        max_price_kobo: _k(300000),
        estimated_duration_min: 60,
        features: ["Coach-Grade Equipment", "Passenger Logistics Support", "Inter-State Capable", "Insurance Accepted"],
      },
    ],
  },

  // ─── 4. Tire Change ─────────────────────────────────────────────────
  {
    slug: "tire_change",
    category: "tire",
    name: "Tire Change",
    short_description: "Change, repair, balance, align",
    description:
      "Mobile tire services brought to you. Tire size matters for pricing — pick the closest match to your vehicle.",
    icon: "circle",
    subservices: [
      {
        slug: "tc_size_14",
        name: '14" Tires',
        short_description: "Compact cars (Picanto, Spark)",
        description: "Tire change for 14-inch wheels — typical of compact sedans and city cars. Compatible brands: Dunlop, Michelin, Bridgestone, Goodyear, Pirelli.",
        base_price_kobo: _k(8000),
        min_price_kobo: _k(6000),
        max_price_kobo: _k(15000),
        estimated_duration_min: 25,
        features: ["Compatible: 175/65R14, 185/70R14", "Brand: Dunlop / Michelin / Bridgestone / Goodyear / Pirelli", "On-Site Mounting", "Old Tire Disposal"],
      },
      {
        slug: "tc_size_15",
        name: '15" Tires',
        short_description: "Corolla, Civic, Rio",
        description: "Tire change for 15-inch wheels — typical of mid-size sedans. Compatible brands: Dunlop, Michelin, Bridgestone, Goodyear, Pirelli, Hankook.",
        base_price_kobo: _k(10000),
        min_price_kobo: _k(8000),
        max_price_kobo: _k(20000),
        estimated_duration_min: 25,
        features: ["Compatible: 185/65R15, 195/65R15", "Multi-Brand Stock", "On-Site Mounting", "Free Pressure Top-Up"],
      },
      {
        slug: "tc_size_16",
        name: '16" Tires',
        short_description: "Camry, Accord, mid SUVs",
        description: "Tire change for 16-inch wheels — typical of executive sedans and mid SUVs.",
        base_price_kobo: _k(12000),
        min_price_kobo: _k(10000),
        max_price_kobo: _k(25000),
        estimated_duration_min: 30,
        features: ["Compatible: 205/55R16, 215/65R16", "Premium Brand Options", "On-Site Mounting", "Wheel Balancing Available"],
      },
      {
        slug: "tc_size_17",
        name: '17" Tires',
        short_description: "RX, CR-V, Highlander",
        description: "Tire change for 17-inch wheels — typical of crossovers and full-size SUVs.",
        base_price_kobo: _k(15000),
        min_price_kobo: _k(12000),
        max_price_kobo: _k(35000),
        estimated_duration_min: 30,
        features: ["Compatible: 215/55R17, 225/65R17", "Premium Brand Options", "On-Site Mounting", "Wheel Balancing Available"],
      },
      {
        slug: "tc_size_18",
        name: '18" Tires',
        short_description: "Prado, Tundra, luxury SUVs",
        description: "Tire change for 18-inch wheels — typical of luxury SUVs and performance sedans.",
        base_price_kobo: _k(22000),
        min_price_kobo: _k(18000),
        max_price_kobo: _k(60000),
        estimated_duration_min: 35,
        features: ["Compatible: 235/55R18, 265/60R18", "Performance Brand Options", "On-Site Mounting", "Wheel Balancing + Alignment Available"],
      },
      {
        slug: "tc_wheel_balancing",
        name: "Wheel Balancing",
        short_description: "Eliminate wobble at speed",
        description: "Computer wheel balancing on all four wheels using lead-free weights.",
        base_price_kobo: _k(8000),
        min_price_kobo: _k(6000),
        max_price_kobo: _k(15000),
        estimated_duration_min: 30,
      },
      {
        slug: "tc_wheel_alignment",
        name: "Wheel Alignment",
        short_description: "Restore proper geometry",
        description: "Four-wheel laser alignment to manufacturer spec. Test drive included.",
        base_price_kobo: _k(15000),
        min_price_kobo: _k(12000),
        max_price_kobo: _k(25000),
        estimated_duration_min: 45,
      },
      {
        slug: "tc_tire_rotation",
        name: "Tire Rotation",
        short_description: "Even out wear",
        description: "Rotate tires in factory-recommended pattern, check pressures and torque.",
        base_price_kobo: _k(5000),
        min_price_kobo: _k(3000),
        max_price_kobo: _k(8000),
        estimated_duration_min: 25,
      },
      {
        slug: "tc_valve_replacement",
        name: "Valve Replacement",
        short_description: "Stop slow leaks",
        description: "Replace rubber or TPMS valve stems and re-seat tire bead.",
        base_price_kobo: _k(3000),
        min_price_kobo: _k(2000),
        max_price_kobo: _k(8000),
        estimated_duration_min: 20,
      },
    ],
  },

  // ─── 5. Battery Boost / Battery Replacement ─────────────────────────
  {
    slug: "battery_service",
    category: "battery",
    name: "Battery Boost / Battery Replacement",
    short_description: "Jump, test, replace anywhere",
    description: "Mobile battery service. Pick by capacity (Ah) — we'll bring the right OEM-spec replacement to you.",
    icon: "battery-charging",
    subservices: [
      {
        slug: "bs_45ah",
        name: "45Ah Battery",
        short_description: "City cars (Picanto, Spark, Yaris)",
        description: "Replacement 45Ah maintenance-free battery for compact city cars. Brands: Exide, Bosch, Saclux, Tudor.",
        base_price_kobo: _k(35000),
        min_price_kobo: _k(28000),
        max_price_kobo: _k(45000),
        estimated_duration_min: 30,
        features: ["Compatible: Picanto, Spark, Yaris", "Brand: Exide / Bosch / Saclux / Tudor", "Free Health Test"],
      },
      {
        slug: "bs_60ah",
        name: "60Ah Battery",
        short_description: "Mid sedans (Corolla, Civic)",
        description: "Replacement 60Ah battery for mid-size sedans. Brands: Exide, Bosch, Varta, Yuasa.",
        base_price_kobo: _k(45000),
        min_price_kobo: _k(38000),
        max_price_kobo: _k(60000),
        estimated_duration_min: 30,
        features: ["Compatible: Corolla, Civic, Rio", "Brand: Exide / Bosch / Varta / Yuasa", "Free Health Test"],
      },
      {
        slug: "bs_70ah",
        name: "70Ah Battery",
        short_description: "Larger sedans + small SUVs (Camry, CR-V)",
        description: "Replacement 70Ah battery for executive sedans and compact SUVs. Brands: Exide, Bosch, Varta, Yuasa, Optima.",
        base_price_kobo: _k(55000),
        min_price_kobo: _k(45000),
        max_price_kobo: _k(75000),
        estimated_duration_min: 35,
        features: ["Compatible: Camry, Accord, CR-V, RAV4", "Brand: Exide / Bosch / Varta / Yuasa / Optima", "Free Health Test"],
      },
      {
        slug: "bs_100ah",
        name: "100Ah Battery",
        short_description: "Full-size SUVs + trucks (Prado, Hilux)",
        description: "Replacement 100Ah heavy-duty battery for full-size SUVs and pickup trucks. Brands: Exide, Bosch, Varta, Optima, AC Delco.",
        base_price_kobo: _k(85000),
        min_price_kobo: _k(65000),
        max_price_kobo: _k(120000),
        estimated_duration_min: 40,
        features: ["Compatible: Prado, Highlander, Hilux, Ranger", "Brand: Exide / Bosch / Varta / Optima / AC Delco", "Free Health Test"],
      },
      {
        slug: "bs_boost",
        name: "Battery Boost (Jump Start)",
        short_description: "Dead battery? We'll jump it.",
        description: "Mobile jump start service. Boost + health test included so you know if you need a replacement.",
        base_price_kobo: _k(7000),
        min_price_kobo: _k(5000),
        max_price_kobo: _k(12000),
        estimated_duration_min: 15,
        features: ["Boost + Crank Test", "Multi-Meter Health Read", "Replacement Advice", "Free Top-Up Within 7 Days"],
      },
      {
        slug: "bs_test",
        name: "Battery Testing",
        short_description: "Multi-meter + CCA test",
        description: "Diagnose battery and charging system. We test cold-cranking amps, internal resistance, alternator output, and parasitic draw.",
        base_price_kobo: _k(5000),
        min_price_kobo: _k(3000),
        max_price_kobo: _k(10000),
        estimated_duration_min: 20,
        features: ["CCA Test", "Internal Resistance", "Alternator Output", "Parasitic Draw Check"],
      },
      {
        slug: "bs_alternator_test",
        name: "Alternator Test",
        short_description: "Is the alternator the problem?",
        description: "Test alternator output under load. We'll diagnose whether the battery, alternator, or wiring is at fault.",
        base_price_kobo: _k(8000),
        min_price_kobo: _k(5000),
        max_price_kobo: _k(15000),
        estimated_duration_min: 25,
      },
      {
        slug: "bs_charging_system",
        name: "Charging System Inspection",
        short_description: "Full electrical diagnostic",
        description: "End-to-end inspection of battery, alternator, belt, regulator and wiring. Written report included.",
        base_price_kobo: _k(12000),
        min_price_kobo: _k(8000),
        max_price_kobo: _k(25000),
        estimated_duration_min: 40,
      },
    ],
  },

  // ─── 6. Car Rental Fleet ────────────────────────────────────────────
  {
    slug: "car_rental_fleet",
    category: "rental",
    name: "Car Rental Fleet",
    short_description: "Daily, weekly, monthly rentals",
    description:
      "Rent a clean, insured Maxton fleet vehicle by the day, week or month. Includes airport pickup and 24/7 roadside.",
    icon: "car",
    subservices: [
      {
        slug: "cr_sedan",
        name: "Sedan Rentals",
        short_description: "Corolla, Camry, Accord, Rio, Elantra",
        description:
          "Comfortable sedans for business or city. Examples: Toyota Corolla, Toyota Camry, Honda Accord, Kia Rio, Hyundai Elantra.",
        base_price_kobo: _k(25000),
        min_price_kobo: _k(20000),
        max_price_kobo: _k(45000),
        weekly_price_kobo: _k(160000),
        monthly_price_kobo: _k(600000),
        estimated_duration_min: 60,
        features: ["Toyota Corolla", "Toyota Camry", "Honda Accord", "Kia Rio", "Hyundai Elantra", "Airport Pickup", "Full Insurance"],
      },
      {
        slug: "cr_suv",
        name: "SUV Rentals",
        short_description: "Prado, Highlander, RX, CR-V, Explorer",
        description:
          "Family and exec SUVs. Examples: Toyota Prado, Toyota Highlander, Lexus RX350, Honda CR-V, Ford Explorer.",
        base_price_kobo: _k(50000),
        min_price_kobo: _k(40000),
        max_price_kobo: _k(85000),
        weekly_price_kobo: _k(320000),
        monthly_price_kobo: _k(1200000),
        estimated_duration_min: 60,
        features: ["Toyota Prado", "Toyota Highlander", "Lexus RX350", "Honda CR-V", "Ford Explorer", "Driver Available", "Full Insurance"],
      },
      {
        slug: "cr_pickup",
        name: "Pickup / Truck Rentals",
        short_description: "Hilux, Ranger, L200, Navara, D-Max",
        description:
          "Workhorse pickups for cargo, off-road or job sites. Examples: Toyota Hilux, Ford Ranger, Mitsubishi L200, Nissan Navara, Isuzu D-Max.",
        base_price_kobo: _k(45000),
        min_price_kobo: _k(35000),
        max_price_kobo: _k(75000),
        weekly_price_kobo: _k(280000),
        monthly_price_kobo: _k(1050000),
        estimated_duration_min: 60,
        features: ["Toyota Hilux", "Ford Ranger", "Mitsubishi L200", "Nissan Navara", "Isuzu D-Max", "Full Insurance", "Cargo Net Included"],
      },
    ],
  },
];

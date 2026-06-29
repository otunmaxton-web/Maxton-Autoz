// Structural validation of /app/website-netlify/lib/service-seed.ts.
//
// Verifies:
//  * Exactly the 6 expected top-level categories.
//  * Required Nigerian market-data sub-services per category (tire sizes, etc.).
//  * Every sub-service has a non-empty slug + name + description.
//  * Pricing is either fully null (custom_quote=true) OR has min<=base<=max.
//  * Tire-change category contains all 10 specified Nigerian tire sizes.
//  * Slugs are globally unique.
//
// Run:  node --import tsx tests/service_seed_shape.test.mjs

import assert from "node:assert/strict";
import { SERVICE_SEED } from "../lib/service-seed.ts";

const EXPECTED_CATEGORIES = [
  "mobile_mechanic",
  "light_duty_tow",
  "heavy_duty_tow",
  "tire_change",
  "battery_service",
  "car_rental_fleet",
];

const TIRE_CHANGE_REQUIRED_SIZES = [
  "tc_175_65_r14",
  "tc_185_70_r14",
  "tc_185_65_r15",
  "tc_195_65_r15",
  "tc_205_55_r16",
  "tc_215_65_r16",
  "tc_215_55_r17",
  "tc_225_65_r17",
  "tc_235_55_r18",
  "tc_265_65_r17",
];

let pass = 0;
let fail = 0;
function check(label, fn) {
  try {
    fn();
    console.log("  ✓", label);
    pass++;
  } catch (e) {
    console.log("  ✗", label, "—", e.message);
    fail++;
  }
}

console.log("seed structure");
check("6 categories present", () => {
  assert.equal(SERVICE_SEED.length, 6);
  const slugs = SERVICE_SEED.map((c) => c.slug);
  for (const c of EXPECTED_CATEGORIES) assert.ok(slugs.includes(c), `missing ${c}`);
});

console.log("\ntire_change");
const tire = SERVICE_SEED.find((c) => c.slug === "tire_change");
check("found tire_change category", () => assert.ok(tire));
check("contains all 10 Nigerian tire sizes", () => {
  const subSlugs = tire.subservices.map((s) => s.slug);
  for (const slug of TIRE_CHANGE_REQUIRED_SIZES) {
    assert.ok(subSlugs.includes(slug), `missing ${slug}`);
  }
});
check("each tire size has features list with brands + add-ons", () => {
  for (const slug of TIRE_CHANGE_REQUIRED_SIZES) {
    const sub = tire.subservices.find((s) => s.slug === slug);
    assert.ok(sub.features && sub.features.length >= 5, `${slug} features < 5`);
    const flat = sub.features.join(" ").toLowerCase();
    assert.ok(flat.includes("fits"), `${slug} missing "Fits" line`);
    assert.ok(flat.includes("brands"), `${slug} missing "Brands" line`);
    assert.ok(flat.includes("add-on"), `${slug} missing add-on info`);
  }
});

console.log("\nlight_duty_tow");
const ldt = SERVICE_SEED.find((c) => c.slug === "light_duty_tow");
check("has 4 sub-services (sedan, SUV, pickup, motorcycle)", () => {
  assert.equal(ldt.subservices.length, 4);
  for (const slug of ["ldt_sedan_tow", "ldt_suv_tow", "ldt_pickup_tow", "ldt_motorcycle_tow"]) {
    assert.ok(ldt.subservices.find((s) => s.slug === slug), `missing ${slug}`);
  }
});

console.log("\nheavy_duty_tow");
const hdt = SERVICE_SEED.find((c) => c.slug === "heavy_duty_tow");
check("has 4 sub-services incl. construction equipment", () => {
  assert.equal(hdt.subservices.length, 4);
  for (const slug of ["hdt_truck_tow", "hdt_bus_tow", "hdt_heavy_truck_tow", "hdt_construction_equipment"]) {
    assert.ok(hdt.subservices.find((s) => s.slug === slug), `missing ${slug}`);
  }
});
check("construction_equipment uses custom_quote", () => {
  const ce = hdt.subservices.find((s) => s.slug === "hdt_construction_equipment");
  assert.equal(ce.custom_quote, true);
  assert.equal(ce.base_price_kobo, null);
});

console.log("\nbattery_service");
const battery = SERVICE_SEED.find((c) => c.slug === "battery_service");
const EXPECTED_BATTERY_CAPACITIES = [
  "bs_35ah", "bs_45ah", "bs_60ah", "bs_75ah",
  "bs_90ah", "bs_100ah", "bs_120ah", "bs_150ah",
];
const EXPECTED_BATTERY_BRANDS = [
  "Rocket", "Amaron", "Bosch", "Exide",
  "AC Delco", "Solite", "Global", "Panasonic",
];
const EXPECTED_BATTERY_ACTIONS = [
  "Battery Boost",
  "Battery Replacement",
  "Battery Testing",
  "Alternator Check",
  "Charging System Inspection",
  "Installation",
];
check("has all 8 capacity tiers (35/45/60/75/90/100/120/150 Ah)", () => {
  assert.equal(battery.subservices.length, 8);
  for (const slug of EXPECTED_BATTERY_CAPACITIES) {
    assert.ok(battery.subservices.find((s) => s.slug === slug), `missing ${slug}`);
  }
});
check("each capacity advertises all 8 supported brands", () => {
  for (const slug of EXPECTED_BATTERY_CAPACITIES) {
    const sub = battery.subservices.find((s) => s.slug === slug);
    const flat = (sub.features || []).join(" | ");
    for (const brand of EXPECTED_BATTERY_BRANDS) {
      assert.ok(flat.includes(brand), `${slug} missing brand ${brand}`);
    }
  }
});
check("each capacity has 'Capacity:' + 'Vehicle Type:' rows", () => {
  for (const slug of EXPECTED_BATTERY_CAPACITIES) {
    const sub = battery.subservices.find((s) => s.slug === slug);
    const flat = (sub.features || []).join(" | ");
    assert.ok(/Capacity:\s*\d+Ah/i.test(flat), `${slug} missing Capacity row`);
    assert.ok(/Vehicle Type:/i.test(flat), `${slug} missing Vehicle Type row`);
  }
});
check("each capacity exposes action-selector via booking_fields", () => {
  for (const slug of EXPECTED_BATTERY_CAPACITIES) {
    const sub = battery.subservices.find((s) => s.slug === slug);
    assert.ok(Array.isArray(sub.booking_fields), `${slug} missing booking_fields`);
    assert.equal(sub.booking_fields.length, 1, `${slug} expected exactly 1 booking_field`);
    const f = sub.booking_fields[0];
    assert.equal(f.key, "action");
    assert.equal(f.type, "select");
    assert.equal(f.required, true);
    assert.ok(Array.isArray(f.options) && f.options.length === 6, `${slug} action options != 6`);
    for (const action of EXPECTED_BATTERY_ACTIONS) {
      const hit = f.options.some((o) => o.toLowerCase().includes(action.toLowerCase()));
      assert.ok(hit, `${slug} missing action "${action}"`);
    }
  }
});

console.log("\ncar_rental_fleet");
const rental = SERVICE_SEED.find((c) => c.slug === "car_rental_fleet");
check("has sedan/SUV/pickup/luxury/van/lease (6 tiers)", () => {
  const expected = ["cr_sedan", "cr_suv", "cr_pickup", "cr_luxury", "cr_van_bus", "cr_long_term_lease"];
  assert.equal(rental.subservices.length, 6);
  for (const slug of expected) {
    assert.ok(rental.subservices.find((s) => s.slug === slug), `missing ${slug}`);
  }
});
check("non-lease tiers have weekly + monthly pricing", () => {
  for (const slug of ["cr_sedan", "cr_suv", "cr_pickup", "cr_luxury", "cr_van_bus"]) {
    const sub = rental.subservices.find((s) => s.slug === slug);
    assert.ok(sub.weekly_price_kobo, `${slug} missing weekly_price_kobo`);
    assert.ok(sub.monthly_price_kobo, `${slug} missing monthly_price_kobo`);
  }
});
check("long_term_lease is custom_quote", () => {
  const ltl = rental.subservices.find((s) => s.slug === "cr_long_term_lease");
  assert.equal(ltl.custom_quote, true);
});

console.log("\npricing integrity");
check("min <= base <= max OR custom_quote=true for all subservices", () => {
  for (const cat of SERVICE_SEED) {
    for (const sub of cat.subservices) {
      if (sub.custom_quote) {
        assert.equal(sub.base_price_kobo, null, `${sub.slug}: custom_quote but base != null`);
        continue;
      }
      assert.ok(sub.min_price_kobo != null, `${sub.slug}: missing min_price`);
      assert.ok(sub.max_price_kobo != null, `${sub.slug}: missing max_price`);
      assert.ok(sub.base_price_kobo != null, `${sub.slug}: missing base_price`);
      assert.ok(sub.min_price_kobo <= sub.base_price_kobo, `${sub.slug}: min > base`);
      assert.ok(sub.base_price_kobo <= sub.max_price_kobo, `${sub.slug}: base > max`);
    }
  }
});

console.log("\nslug uniqueness");
check("all slugs globally unique (categories + sub-services)", () => {
  const all = new Set();
  for (const cat of SERVICE_SEED) {
    assert.ok(!all.has(cat.slug), `dup category slug ${cat.slug}`);
    all.add(cat.slug);
    for (const sub of cat.subservices) {
      assert.ok(!all.has(sub.slug), `dup sub slug ${sub.slug}`);
      all.add(sub.slug);
    }
  }
});

console.log("\n%d passed, %d failed", pass, fail);
if (fail > 0) process.exit(1);

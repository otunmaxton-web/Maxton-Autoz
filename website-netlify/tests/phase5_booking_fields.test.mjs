#!/usr/bin/env node
/**
 * Phase 5 Booking Intelligence — contract tests for the public booking endpoint.
 *
 * Validates:
 *   1. The handler still exports, supports OPTIONS, and rejects bad methods.
 *   2. When a `booking_fields` object is included in the payload, the handler
 *      handles it gracefully (would-persist; in this unit test the DB is not
 *      reachable so we expect 503 database_unavailable, not 500).
 *   3. Malformed `booking_fields` (array, string, null, primitives) are
 *      coerced to {} without 500-ing.
 *
 * Run: node tests/phase5_booking_fields.test.mjs
 */
import { build } from "esbuild";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "_phase5_dist");
mkdirSync(outDir, { recursive: true });

async function bundle(entry) {
  const outFile = join(outDir, entry.replace(/\.mts$/, ".mjs").split("/").pop());
  await build({
    entryPoints: [join(here, "..", "netlify", "functions", entry)],
    bundle: true,
    platform: "node",
    format: "esm",
    outfile: outFile,
    external: ["@netlify/functions", "@netlify/database", "drizzle-orm", "drizzle-orm/*", "pg", "pg-native"],
    sourcemap: "inline",
    target: "node20",
    logLevel: "error",
  });
  return outFile;
}

let passed = 0, failed = 0;
function check(name, fn) {
  try { fn(); console.log(`[PASS] ${name}`); passed++; }
  catch (e) { console.error(`[FAIL] ${name}\n       ${e.message}`); failed++; }
}

console.log("=== Phase 5: booking endpoint accepts booking_fields ===\n");

const bookingOut = await bundle("booking.mts");
const mod = await import(pathToFileURL(bookingOut).href);
const handler = mod.handler;
check("booking: exports handler", () => assert.equal(typeof handler, "function"));

async function call(method, body, headers = {}) {
  return handler({
    httpMethod: method,
    headers: { "content-type": "application/json", ...headers },
    body: body == null ? null : JSON.stringify(body),
    queryStringParameters: {},
  });
}

const VALID = {
  name: "Phase5 Tester",
  email: "phase5@maxton.test",
  phone: "+2348012345678",
  service: "Tire Replacement",
  vehicle_make: "Toyota",
  vehicle_model: "Camry",
  vehicle_year: "2020",
  preferred_date: "2026-07-01",
  preferred_time: "10:00",
  location: "12 Awolowo Way, Ikeja, Lagos",
  notes: "Front-right tire flat.",
};

const optRes = await call("OPTIONS");
check("booking: OPTIONS -> 204", () => assert.equal(optRes.statusCode, 204));

const getRes = await call("GET");
check("booking: GET -> 200 hint", () => assert.equal(getRes.statusCode, 200));

const putRes = await call("PUT");
check("booking: PUT -> 405", () => assert.equal(putRes.statusCode, 405));

const bad = await call("POST", { ...VALID, email: "not-an-email" });
check("booking: invalid email -> 400", () => assert.equal(bad.statusCode, 400));

// Without DB this returns 503; we just need to confirm it's NOT 500 (which would
// indicate the booking_fields parsing pipeline threw).
const noExtras = await call("POST", VALID);
check(
  "booking: valid without booking_fields -> not 500",
  () => assert.ok(noExtras.statusCode < 500 || noExtras.statusCode === 503, `got ${noExtras.statusCode}`),
);

const withExtras = await call("POST", {
  ...VALID,
  booking_fields: { tire_size: "17\"", brand: "Michelin", quantity: "2" },
});
check(
  "booking: valid with booking_fields object -> not 500",
  () => assert.ok(withExtras.statusCode < 500 || withExtras.statusCode === 503, `got ${withExtras.statusCode}`),
);

for (const m of [null, 7, "string", [], ["a", "b"]]) {
  const r = await call("POST", { ...VALID, booking_fields: m });
  check(
    `booking: malformed booking_fields=${JSON.stringify(m)} -> not 500`,
    () => assert.ok(r.statusCode < 500 || r.statusCode === 503, `got ${r.statusCode}`),
  );
}

// Cleanup.
try { rmSync(outDir, { recursive: true, force: true }); } catch {}

console.log(`\n=== Phase 5 booking fields: ${passed} passed, ${failed} failed ===`);
process.exit(failed === 0 ? 0 : 1);

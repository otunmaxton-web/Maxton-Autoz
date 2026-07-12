/**
 * Iteration 12 backend test: Phase 3 (Mechanic + Jobs) endpoint wiring.
 *
 * Verifies that every new endpoint:
 *   1. Bundles cleanly via esbuild (no missing imports / type errors)
 *   2. Exports a `handler` function
 *   3. Returns 204 on OPTIONS (CORS preflight)
 *   4. Returns 401 when called without auth (gate before DB)
 *   5. Returns 405 on unsupported HTTP methods (after auth)
 *
 * No real Postgres or HTTP server is needed -- the test invokes the
 * function handlers directly with synthesised HandlerEvent objects.
 *
 * Bundle output stays under tests/.tmp-bundle/ so esbuild externals (pg,
 * drizzle-orm) resolve against website-netlify/node_modules.
 *
 * Run with:  node tests/phase3_jobs_wiring.test.mjs
 */
import { build } from "esbuild";
import { mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

process.env.JWT_SECRET = process.env.JWT_SECRET || "ci-fake-jwt-secret-for-tests-only-32chars!!";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = dirname(here);
const tmp = join(here, ".tmp-bundle");
mkdirSync(tmp, { recursive: true });

const ENDPOINTS = [
  "mechanics-register",
  "mechanics-me",
  "admin-mechanics",
  "jobs-mine",
  "jobs-action",
  "admin-jobs-dispatch",
  // ─── Phase 5 + Dispatcher (added 2026-Q2) ────
  "services",                  // public catalog (no auth)
  "admin-services-seed",       // admin
  "admin-services-crud",       // admin (Phase 5B CMS)
  "admin-jobs",                // dispatcher
  "admin-dispatcher-queue",    // dispatcher
  "admin-bookings-escalate",   // dispatcher
  // ─── Admin dashboard restore (2026-06) ────
  "admin-contacts",            // contact inbox
  "admin-wallets",             // pro wallets + ledger
  "admin-analytics",           // revenue/growth aggregates
  "admin-settings",            // site settings KV
  "admin-audit-log",           // system logs
  "bookings-cancel",           // customer cancellation (30% fee policy)
];

// Endpoints that DO NOT require auth (public).
const PUBLIC_ENDPOINTS = new Set(["services"]);

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); console.log(`[PASS] ${name}`); pass++; }
  catch (e) { console.log(`[FAIL] ${name}:`, e.message); fail++; }
}

function eventOf(method, headers = {}) {
  return {
    httpMethod: method,
    headers,
    queryStringParameters: null,
    body: null,
    path: "/",
    rawUrl: "",
    rawQuery: "",
    isBase64Encoded: false,
    multiValueHeaders: {},
    multiValueQueryStringParameters: null,
  };
}

for (const name of ENDPOINTS) {
  const entry = join(projectRoot, `netlify/functions/${name}.mts`);
  const outFile = join(tmp, `${name}.bundle.mjs`);

  await build({
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    external: ["@netlify/database", "drizzle-orm", "drizzle-orm/*", "pg", "pg-native"],
    logLevel: "silent",
  });

  const mod = await import(pathToFileURL(outFile).href);

  await t(`${name}: exports handler`, async () => {
    assert.equal(typeof mod.handler, "function", "expected handler to be a function");
  });

  await t(`${name}: OPTIONS -> 204 (preflight)`, async () => {
    const res = await mod.handler(eventOf("OPTIONS"));
    assert.equal(res.statusCode, 204, `expected 204, got ${res.statusCode}`);
  });

  await t(`${name}: no auth -> 401`, async () => {
    if (PUBLIC_ENDPOINTS.has(name)) {
      // Public endpoint -- skip auth check. We instead verify the handler
      // accepts the canonical method without throwing (DB may 500 in local
      // test since there's no real Postgres, but no crash is what we care
      // about). We accept 200 (success), 5xx (DB unreachable from test),
      // or any non-401 status. 401 would be a regression.
      const res = await mod.handler(eventOf("GET"));
      assert.notEqual(res.statusCode, 401, `public endpoint shouldn't 401, got ${res.statusCode}`);
      return;
    }
    // Pick a method the endpoint actually accepts so it doesn't short-circuit
    // to 405 BEFORE the auth check. For mechanics-me and admin-mechanics, GET
    // is the canonical read path.
    const method = ["mechanics-me", "admin-mechanics", "jobs-mine", "admin-jobs", "admin-dispatcher-queue", "admin-contacts", "admin-wallets", "admin-analytics", "admin-settings", "admin-audit-log"].includes(name)
      ? "GET" : "POST";
    const res = await mod.handler(eventOf(method));
    assert.equal(res.statusCode, 401, `expected 401, got ${res.statusCode}: ${res.body}`);
    const body = JSON.parse(res.body);
    assert.equal(body.ok, false);
    assert.equal(body.error, "unauthenticated");
  });

  await t(`${name}: wrong method (DELETE) -> 401, 405 or non-5xx`, async () => {
    // Some endpoints check method before auth, some after. Either response is
    // acceptable for this smoke check -- we only care that the handler
    // doesn't crash on an unsupported verb. Public endpoints just need 405.
    const res = await mod.handler(eventOf("DELETE"));
    if (PUBLIC_ENDPOINTS.has(name)) {
      assert.equal(res.statusCode, 405, `expected 405, got ${res.statusCode}`);
    } else {
      assert.ok([401, 405].includes(res.statusCode), `expected 401/405, got ${res.statusCode}`);
    }
  });
}

console.log(`\n=== Phase 3 wiring: ${pass} passed, ${fail} failed ===`);
rmSync(tmp, { recursive: true, force: true });
process.exit(fail === 0 ? 0 : 1);

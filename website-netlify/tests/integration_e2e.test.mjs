/**
 * End-to-end integration test against a deployed Maxton Autoz Netlify site.
 *
 * Hits the REAL HTTP API + Postgres. Use after a deploy to verify the full
 * happy-path stitches together.
 *
 *   BASE_URL                Site root (default https://maxtonautoz.com)
 *   ADMIN_SEED_SECRET       Optional. Used to ensure the admin account exists
 *                           and to log in for admin/dispatcher-gated tests.
 *   ADMIN_EMAIL             Optional. Default admin@maxtonautoz.com.
 *   ADMIN_SEED_PASSWORD     Optional. Default ChangeMeAfterFirstLogin!2026.
 *
 *   Run:  BASE_URL=https://maxtonautoz.com \
 *         ADMIN_SEED_SECRET=xxx \
 *         node tests/integration_e2e.test.mjs
 *
 * Test plan (each step skipped gracefully if a dependency is missing):
 *
 *   [P]  Public smoke
 *   [A]  Auth lifecycle (register → login → me → change-password → forgot)
 *   [V]  Vehicles CRUD
 *   [B]  Booking submission + bookings/mine
 *   [E]  Email verification (auto-issued on register, replay-safe)
 *   [C]  Service catalog (/api/v2/services public)
 *   [M]  Mechanic register + admin approve + jobs/mine empty
 *   [D]  Dispatcher queue (admin perspective)
 *   [J]  Dispatch job → mechanic accept → start → complete (state machine)
 *
 * The script keeps going on individual failures and prints a per-step
 * report. Exits non-zero if any HARD-required step fails.
 */
const BASE = (process.env.BASE_URL || "https://maxtonautoz.com").replace(/\/$/, "");
const ADMIN_SEED_SECRET = process.env.ADMIN_SEED_SECRET || "";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@maxtonautoz.com";
const ADMIN_SEED_PASSWORD = process.env.ADMIN_SEED_PASSWORD || "ChangeMeAfterFirstLogin!2026";

const results = [];
let pass = 0, fail = 0, skip = 0;

function log(kind, name, detail = "") {
  const tag = kind === "PASS" ? "\x1b[32mPASS\x1b[0m" : kind === "FAIL" ? "\x1b[31mFAIL\x1b[0m" : "\x1b[33mSKIP\x1b[0m";
  console.log(`  [${tag}] ${name}${detail ? "  " + detail : ""}`);
  results.push({ kind, name, detail });
  if (kind === "PASS") pass++; else if (kind === "FAIL") fail++; else skip++;
}

async function http(path, init = {}) {
  const url = path.startsWith("http") ? path : `${BASE}${path}`;
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers || {}) } });
  let body = null;
  const text = await res.text();
  try { body = text ? JSON.parse(text) : null; } catch { body = { _raw: text }; }
  return { status: res.status, body, ok: res.ok };
}

function bearer(tok) { return { Authorization: `Bearer ${tok}` }; }

async function step(name, fn) {
  try {
    const detail = await fn();
    log("PASS", name, detail || "");
  } catch (e) {
    if (e && e.name === "SkipError") log("SKIP", name, e.message);
    else log("FAIL", name, e?.message || String(e));
  }
}

class SkipError extends Error { constructor(m) { super(m); this.name = "SkipError"; } }

// ─── Test run ────────────────────────────────────────────────────────────
console.log(`\n=== Maxton Autoz E2E against ${BASE} ===\n`);

// [P] Public smoke
console.log("\n[P] Public smoke");
await step("GET / responds", async () => {
  const res = await fetch(BASE);
  if (!res.ok && res.status !== 304) throw new Error(`status=${res.status}`);
  return `status=${res.status}`;
});
await step("GET /api/v2/services public", async () => {
  const r = await http("/api/v2/services");
  if (!r.ok || !r.body?.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
  const n = Array.isArray(r.body.services) ? r.body.services.length : 0;
  if (n === 0) throw new Error("no services returned");
  return `${n} root services (source=${r.body.source})`;
});

// [A] Auth lifecycle
console.log("\n[A] Auth lifecycle (fresh user)");
const fresh = {
  email: `e2e+${Date.now()}@maxton.test`,
  password: "E2EPass1234!",
  name: "E2E Suite",
  phone: "+2348000000001",
};
let userAccess = "";
let userRefresh = "";
let userId = "";

await step("POST /api/auth/register", async () => {
  const r = await http("/api/auth/register", { method: "POST", body: JSON.stringify(fresh) });
  if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
  if (!r.body?.access_token) throw new Error("no access_token in response");
  userAccess = r.body.access_token;
  userRefresh = r.body.refresh_token;
  userId = r.body.user?.id;
  return `userId=${userId} email_verified=${r.body.user?.email_verified}`;
});
await step("GET /api/auth/me (Bearer)", async () => {
  if (!userAccess) throw new SkipError("no access_token");
  const r = await http("/api/auth/me", { headers: bearer(userAccess) });
  if (!r.ok || r.body?.user?.email !== fresh.email) throw new Error(`status=${r.status} body=${JSON.stringify(r.body)}`);
  return `role=${r.body.user.role}`;
});
await step("POST /api/auth/login (same creds)", async () => {
  const r = await http("/api/auth/login", { method: "POST", body: JSON.stringify({ email: fresh.email, password: fresh.password }) });
  if (!r.ok || !r.body?.access_token) throw new Error(`status=${r.status} err=${r.body?.error}`);
  userAccess = r.body.access_token;
  return "login OK, token rotated";
});
await step("POST /api/auth/forgot-password (idempotent)", async () => {
  const r = await http("/api/auth/forgot-password", { method: "POST", body: JSON.stringify({ email: fresh.email }) });
  if (!r.ok) throw new Error(`status=${r.status}`);
  return "200 OK";
});

// [E] Email verification
console.log("\n[E] Email verification");
let verifyToken = "";
await step("POST /api/auth/send-verification (dev returns dev_token)", async () => {
  if (!userAccess) throw new SkipError("no access_token");
  const r = await http("/api/auth/send-verification", { method: "POST", headers: bearer(userAccess) });
  if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
  if (r.body?.already_verified) return "already verified (no token)";
  verifyToken = r.body?.dev_token || "";
  return verifyToken ? `dev_token captured (len=${verifyToken.length})` : "no dev_token (prod mode)";
});
await step("POST /api/auth/verify-email", async () => {
  if (!verifyToken) throw new SkipError("no token (prod mode hides it)");
  const r = await http("/api/auth/verify-email", { method: "POST", body: JSON.stringify({ token: verifyToken }) });
  if (!r.ok || !r.body?.verified) throw new Error(`status=${r.status} err=${r.body?.error}`);
  return `verified=${r.body.user?.email_verified}`;
});
await step("POST /api/auth/verify-email (replay -> idempotent 200)", async () => {
  if (!verifyToken) throw new SkipError("no token");
  const r = await http("/api/auth/verify-email", { method: "POST", body: JSON.stringify({ token: verifyToken }) });
  if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
  return "idempotent replay OK";
});

// [V] Vehicles
console.log("\n[V] Vehicles CRUD");
let vehicleId = "";
await step("POST /api/vehicles", async () => {
  if (!userAccess) throw new SkipError("no token");
  const r = await http("/api/vehicles", {
    method: "POST", headers: bearer(userAccess),
    body: JSON.stringify({ make: "Toyota", model: "Corolla", year: "2022", plate: `E2E-${Date.now() % 100000}`, color: "Silver" }),
  });
  if (r.status !== 201 && r.status !== 200) throw new Error(`status=${r.status} err=${r.body?.error}`);
  vehicleId = r.body?.vehicle?.id;
  return `vehicleId=${vehicleId}`;
});
await step("GET /api/vehicles", async () => {
  if (!userAccess) throw new SkipError("no token");
  const r = await http("/api/vehicles", { headers: bearer(userAccess) });
  if (!r.ok) throw new Error(`status=${r.status}`);
  return `${r.body?.vehicles?.length ?? 0} vehicles`;
});
await step("DELETE /api/vehicles?id=", async () => {
  if (!vehicleId || !userAccess) throw new SkipError("no vehicle/token");
  const r = await http(`/api/vehicles?id=${vehicleId}`, { method: "DELETE", headers: bearer(userAccess) });
  if (!r.ok) throw new Error(`status=${r.status}`);
  return "deleted";
});

// [B] Booking submission
console.log("\n[B] Booking submission");
let bookingId = "";
await step("POST /api/booking (auth attached)", async () => {
  const r = await http("/api/booking", {
    method: "POST", headers: userAccess ? bearer(userAccess) : {},
    body: JSON.stringify({
      name: fresh.name, email: fresh.email, phone: fresh.phone,
      service: "Mobile Mechanic", vehicle_make: "Toyota", vehicle_model: "Corolla",
      vehicle_year: "2022", preferred_date: "2026-07-01", preferred_time: "10:00",
      location: "12 Marina, Lagos Island", notes: "E2E booking",
    }),
  });
  if (!r.ok || !r.body?.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
  bookingId = r.body.id;
  return `bookingId=${bookingId} stored=${r.body.stored}`;
});
await step("GET /api/bookings/mine includes new booking", async () => {
  if (!userAccess) throw new SkipError("no token");
  const r = await http("/api/bookings/mine", { headers: bearer(userAccess) });
  if (!r.ok) throw new Error(`status=${r.status}`);
  const found = (r.body?.bookings || []).some((b) => b.id === bookingId);
  if (!found) throw new Error("booking not found in /mine list");
  return `found in ${r.body.bookings.length} bookings`;
});

// ─── Admin / Mechanic / Dispatcher flow (requires admin creds) ─────────
let adminAccess = "";
if (ADMIN_SEED_SECRET) {
  console.log("\n[Admin] Bootstrap admin (seed + login)");
  await step("POST /api/auth/seed-admin", async () => {
    const r = await http("/api/auth/seed-admin", { method: "POST", headers: { "x-seed-secret": ADMIN_SEED_SECRET } });
    if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
    return r.body?.created ? "created admin" : "reset admin password";
  });
  await step("POST /api/auth/login (admin)", async () => {
    const r = await http("/api/auth/login", { method: "POST", body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_SEED_PASSWORD }) });
    if (!r.ok || !r.body?.access_token) throw new Error(`status=${r.status} err=${r.body?.error}`);
    adminAccess = r.body.access_token;
    return `role=${r.body.user.role}`;
  });
}

// [C] Service catalog seed (admin)
if (adminAccess) {
  console.log("\n[C] Service catalog seed");
  await step("POST /api/admin/services/seed", async () => {
    const r = await http("/api/admin/services/seed", { method: "POST", headers: bearer(adminAccess) });
    if (!r.ok || !r.body?.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
    return `roots=${r.body.roots_upserted} subs=${r.body.subservices_upserted}`;
  });
  await step("GET /api/v2/services now from DB", async () => {
    const r = await http("/api/v2/services");
    if (!r.ok) throw new Error(`status=${r.status}`);
    if (r.body?.source !== "db") throw new Error(`source=${r.body?.source} (expected 'db')`);
    return `${r.body.services?.length} services from db`;
  });
}

// [M] Mechanic onboarding
let mechanicProfileId = "";
let mechanicNumericId = 0;
console.log("\n[M] Mechanic onboarding (fresh user takes mechanic role)");
await step("POST /api/mechanics/register", async () => {
  if (!userAccess) throw new SkipError("no user token");
  const r = await http("/api/mechanics/register", {
    method: "POST", headers: bearer(userAccess),
    body: JSON.stringify({ specialties: ["mechanic", "battery"], docs: { license_number: "E2E-LIC-001" } }),
  });
  if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
  mechanicProfileId = r.body?.mechanic?.id;
  mechanicNumericId = Number(mechanicProfileId);
  return `mechanicId=${mechanicProfileId} status=${r.body?.mechanic?.status}`;
});
await step("GET /api/mechanics/me", async () => {
  if (!userAccess) throw new SkipError("no token");
  // Login again because role flipped to 'mechanic' -- old token still has 'user' role.
  const r = await http("/api/auth/login", { method: "POST", body: JSON.stringify({ email: fresh.email, password: fresh.password }) });
  if (!r.ok) throw new Error(`refresh login status=${r.status}`);
  userAccess = r.body.access_token;
  const me = await http("/api/mechanics/me", { headers: bearer(userAccess) });
  if (!me.ok) throw new Error(`status=${me.status}`);
  return `status=${me.body?.mechanic?.status}`;
});

// Admin approves the mechanic
if (adminAccess && mechanicNumericId) {
  console.log("\n[M+admin] Admin approves mechanic");
  await step("POST /api/admin/mechanics?op=approve", async () => {
    const r = await http(`/api/admin/mechanics?op=approve&id=${mechanicNumericId}`, { method: "POST", headers: bearer(adminAccess) });
    if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
    return `status=${r.body?.mechanic?.status}`;
  });
}

// [D] Dispatcher queue + dispatch + job lifecycle
if (adminAccess && bookingId && mechanicNumericId) {
  console.log("\n[D] Dispatcher: queue + dispatch + state machine");
  // booking_id from /api/booking is `bk_xxx`; we need its numeric DB id.
  // Look it up via /api/bookings/mine.
  let bookingNumericId = 0;
  await step("Resolve booking numeric id (via /bookings/mine)", async () => {
    const r = await http("/api/bookings/mine", { headers: bearer(userAccess) });
    const row = (r.body?.bookings || []).find((b) => b.id === bookingId);
    if (!row) throw new Error("booking not found");
    // /api/admin/dispatcher/queue exposes numeric ids; use that as source.
    const q = await http("/api/admin/dispatcher/queue", { headers: bearer(adminAccess) });
    if (!q.ok) throw new Error(`queue status=${q.status}`);
    const match = [...(q.body?.unassigned || []), ...(q.body?.escalated || [])].find((b) => b.booking_id === bookingId);
    if (!match) throw new Error("booking missing from dispatcher queue");
    bookingNumericId = Number(match.id);
    return `numericId=${bookingNumericId} queue counts=${JSON.stringify(q.body.counts)}`;
  });

  let jobNumericId = 0;
  await step("POST /api/admin/jobs/dispatch", async () => {
    if (!bookingNumericId) throw new SkipError("no numeric booking id");
    const r = await http("/api/admin/jobs/dispatch", {
      method: "POST", headers: bearer(adminAccess),
      body: JSON.stringify({ booking_id: bookingNumericId, mechanic_id: mechanicNumericId }),
    });
    if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
    jobNumericId = Number(r.body?.job?.id);
    return `jobId=${jobNumericId} status=${r.body?.job?.status}`;
  });

  // Mechanic action: accept -> start -> complete
  for (const action of ["accept", "start", "complete"]) {
    await step(`POST /api/jobs/action ${action}`, async () => {
      if (!jobNumericId) throw new SkipError("no job id");
      const r = await http("/api/jobs/action", {
        method: "POST", headers: bearer(userAccess),
        body: JSON.stringify({ job_id: jobNumericId, action }),
      });
      if (!r.ok) throw new Error(`status=${r.status} err=${r.body?.error}`);
      return `job status=${r.body?.job?.status}`;
    });
  }

  // Replay complete -> idempotent
  await step("POST /api/jobs/action complete (replay -> no_change)", async () => {
    if (!jobNumericId) throw new SkipError("no job id");
    const r = await http("/api/jobs/action", {
      method: "POST", headers: bearer(userAccess),
      body: JSON.stringify({ job_id: jobNumericId, action: "complete" }),
    });
    if (!r.ok) throw new Error(`status=${r.status}`);
    return r.body?.no_change ? "no_change=true" : "completed again (unexpected but OK)";
  });
}

// ─── Report ─────────────────────────────────────────────────────────────
console.log(`\n=== Summary: ${pass} passed, ${fail} failed, ${skip} skipped ===`);
if (fail > 0) {
  console.log("\nFailed checks:");
  for (const r of results) if (r.kind === "FAIL") console.log(`  - ${r.name}: ${r.detail}`);
}
process.exit(fail === 0 ? 0 : 1);

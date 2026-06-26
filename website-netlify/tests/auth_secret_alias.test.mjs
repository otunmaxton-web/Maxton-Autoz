/**
 * Iteration 9 backend test: verifies that the auth helper accepts JWT_SECRET,
 * AUTH_SECRET, or NEXTAUTH_SECRET interchangeably for issuing/verifying tokens,
 * and that refresh-secret falls back to "<authSecret>/refresh" when
 * JWT_REFRESH_SECRET is not set.
 *
 * Runs without a Postgres connection because the only auth.ts code paths
 * exercised here are the pure-JWT helpers (no DB calls).
 *
 * Usage:
 *   node tests/auth_secret_alias.test.mjs
 */
import { build } from "esbuild";
import { writeFileSync, rmSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Place bundle inside the website-netlify tree so Node resolves drizzle-orm
// etc. from the project's node_modules.
const here = dirname(fileURLToPath(import.meta.url));
// Resolve project paths relative to this file so the test runs regardless of
// where the repo is checked out (e.g. /app or /opt/build/repo).
const projectRoot = dirname(here); // website-netlify/
const repoRoot = dirname(projectRoot);
const authEntry = join(projectRoot, "netlify/functions/lib/auth.ts");
const reportDir = join(repoRoot, "test_reports/pytest");
const tmp = join(here, ".tmp-bundle");
mkdirSync(tmp, { recursive: true });
const outFile = join(tmp, "auth.bundle.mjs");

const SECRET_NAMES = ["JWT_SECRET", "AUTH_SECRET", "NEXTAUTH_SECRET"];
const REFRESH_NAMES = ["JWT_REFRESH_SECRET"];

let pass = 0,
  fail = 0;
const results = [];
function assert(name, cond, detail = "") {
  if (cond) {
    pass++;
    console.log(`  PASS  ${name}`);
    results.push({ name, ok: true });
  } else {
    fail++;
    console.log(`  FAIL  ${name} ${detail}`);
    results.push({ name, ok: false, detail });
  }
}

async function main() {
  // Bundle auth.ts into a single ESM file with deps inlined except node built-ins.
  // The db module is included but only invoked lazily on attribute access, so it
  // never runs during these tests.
  await build({
    entryPoints: [authEntry],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    external: ["@netlify/database", "drizzle-orm", "drizzle-orm/*", "pg"],
    logLevel: "error",
  });

  // Clear every secret-related env var so each test starts clean.
  for (const n of [...SECRET_NAMES, ...REFRESH_NAMES, "JWT_RESET_SECRET"]) delete process.env[n];

  const auth = await import(pathToFileURL(outFile).href);
  const {
    envAny,
    issueAccessToken,
    verifyAccessToken,
    issueRefreshToken,
    verifyRefreshToken,
    issueResetToken,
    verifyResetToken,
  } = auth;

  // -- A. Signature checks ----------------------------------------------------
  console.log("\n[A] Helper signatures");
  assert("envAny exported", typeof envAny === "function");
  assert(
    "envAny resolves first non-empty",
    (() => {
      process.env.X1 = "";
      process.env.X2 = "hello";
      const r = envAny(["X1", "X2"]);
      delete process.env.X1;
      delete process.env.X2;
      return r === "hello";
    })(),
  );
  assert(
    "envAny falls back when provided",
    envAny(["NOPE_A", "NOPE_B"], "fb") === "fb",
  );
  assert(
    "envAny throws with friendly message when none set",
    (() => {
      try {
        envAny(["NOPE_A", "NOPE_B"]);
        return false;
      } catch (e) {
        return /^Missing env var: any of NOPE_A, NOPE_B$/.test(e.message);
      }
    })(),
  );

  const TEST_USER = { id: 42, email: "a@b.com", role: "user", name: "Alice", phone: "" };
  const TEST_SECRET = "test1234567890abcdefghij";

  async function roundTrip(varName) {
    for (const n of SECRET_NAMES) delete process.env[n];
    process.env[varName] = TEST_SECRET;
    const token = await issueAccessToken(TEST_USER);
    assert(`${varName}: issueAccessToken returns string`, typeof token === "string" && token.split(".").length === 3);
    const payload = await verifyAccessToken(token);
    assert(
      `${varName}: verifyAccessToken payload matches`,
      payload.sub === "42" && payload.email === "a@b.com" && payload.role === "user" && payload.typ === "access",
    );
    delete process.env[varName];
  }

  // -- B. Each alias works on its own ----------------------------------------
  console.log("\n[B] Each of JWT_SECRET / AUTH_SECRET / NEXTAUTH_SECRET works alone");
  await roundTrip("JWT_SECRET");
  await roundTrip("AUTH_SECRET");
  await roundTrip("NEXTAUTH_SECRET");

  // -- C. None set => friendly throw -----------------------------------------
  console.log("\n[C] No secrets set => throws 'Missing env var: any of …'");
  for (const n of SECRET_NAMES) delete process.env[n];
  let threw = null;
  try {
    await issueAccessToken(TEST_USER);
  } catch (e) {
    threw = e;
  }
  assert("issueAccessToken throws when no secret set", threw !== null);
  assert(
    "throw message lists all three names",
    threw &&
      /Missing env var: any of/.test(threw.message) &&
      /JWT_SECRET/.test(threw.message) &&
      /AUTH_SECRET/.test(threw.message) &&
      /NEXTAUTH_SECRET/.test(threw.message),
    threw ? `actual: ${threw.message}` : "",
  );

  // -- D. Refresh fallback uses authSecret + "/refresh" ----------------------
  console.log("\n[D] Refresh token works on AUTH_SECRET alone (derived /refresh)");
  for (const n of [...SECRET_NAMES, ...REFRESH_NAMES]) delete process.env[n];
  process.env.AUTH_SECRET = TEST_SECRET;
  const refreshTok = await issueRefreshToken(TEST_USER);
  assert("issueRefreshToken returns JWT", typeof refreshTok === "string" && refreshTok.split(".").length === 3);
  const refreshPayload = await verifyRefreshToken(refreshTok);
  assert(
    "verifyRefreshToken roundtrip OK (derived secret)",
    refreshPayload.typ === "refresh" && refreshPayload.sub === "42",
  );
  // Make sure cross-secret verification FAILS — i.e. refresh secret really is
  // derived (authSecret + "/refresh"), not equal to access secret.
  let crossFailed = false;
  try {
    await verifyAccessToken(refreshTok);
  } catch {
    crossFailed = true;
  }
  assert("refresh token cannot be verified as access token", crossFailed);

  // -- E. Reset token fallback -----------------------------------------------
  console.log("\n[E] Reset token works on AUTH_SECRET alone (derived /reset)");
  const resetTok = await issueResetToken("user@example.com");
  assert("issueResetToken returns JWT", typeof resetTok === "string" && resetTok.split(".").length === 3);
  const resetPayload = await verifyResetToken(resetTok);
  assert(
    "verifyResetToken roundtrip OK",
    resetPayload.typ === "reset_password" && resetPayload.email === "user@example.com",
  );

  // -- F. Explicit JWT_REFRESH_SECRET overrides derived fallback -------------
  console.log("\n[F] Explicit JWT_REFRESH_SECRET wins over derived fallback");
  process.env.JWT_REFRESH_SECRET = "explicit-refresh-secret-xyz";
  const refreshTok2 = await issueRefreshToken(TEST_USER);
  const refreshPayload2 = await verifyRefreshToken(refreshTok2);
  assert("explicit JWT_REFRESH_SECRET roundtrips", refreshPayload2.sub === "42");
  // Old token (signed with derived secret) must now fail to verify since
  // verify uses the explicit secret instead.
  let explicitMismatch = false;
  try {
    await verifyRefreshToken(refreshTok);
  } catch {
    explicitMismatch = true;
  }
  assert("derived-secret token rejected once explicit JWT_REFRESH_SECRET is set", explicitMismatch);

  console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`);
  rmSync(tmp, { recursive: true, force: true });

  // JUnit-ish summary for the test report.
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(
    join(reportDir, "iter9_auth_alias.json"),
    JSON.stringify({ pass, fail, tests: results }, null, 2),
  );
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("Test runner crashed:", e);
  process.exit(2);
});

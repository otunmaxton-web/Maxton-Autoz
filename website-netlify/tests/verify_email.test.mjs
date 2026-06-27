/**
 * Unit tests for the verify-email JWT helpers (lib/auth.ts).
 *
 *  - issueVerifyEmailToken / verifyVerifyEmailToken roundtrip
 *  - email is normalised to lowercase inside the token
 *  - wrong typ rejected (e.g. an access token can't impersonate a verify token)
 *  - tampered token rejected
 *  - reset token cannot impersonate verify token
 *
 * Bundled with esbuild because lib/auth.ts is TypeScript. The bundle is
 * written inside the project tree (tests/.tmp-bundle/) so that Node can
 * resolve externals (drizzle-orm, pg, ...) from website-netlify/node_modules.
 *
 * Run with:  node tests/verify_email.test.mjs
 */
import { build } from "esbuild";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import assert from "node:assert/strict";

process.env.JWT_SECRET = process.env.JWT_SECRET || "ci-fake-jwt-secret-for-tests-only-32chars!!";
process.env.JWT_VERIFY_TTL_SECONDS = "60";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = dirname(here); // website-netlify/
const authEntry = join(projectRoot, "netlify/functions/lib/auth.ts");
const tmp = join(here, ".tmp-bundle");
mkdirSync(tmp, { recursive: true });
const outFile = join(tmp, "verify-email.bundle.mjs");

await build({
  entryPoints: [authEntry],
  outfile: outFile,
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  // Keep these external so esbuild doesn't try to crawl their (sometimes
  // CJS-only) internals. They are not needed at runtime because we only
  // exercise the pure JWT helpers, not anything that touches `db`.
  external: ["@netlify/database", "drizzle-orm", "drizzle-orm/*", "pg", "pg-native"],
  logLevel: "silent",
});

const m = await import(pathToFileURL(outFile).href);
const { issueVerifyEmailToken, verifyVerifyEmailToken, issueAccessToken, issueResetToken } = m;

let pass = 0, fail = 0;
async function t(name, fn) {
  try { await fn(); console.log(`[PASS] ${name}`); pass++; }
  catch (e) { console.log(`[FAIL] ${name}:`, e.message); fail++; }
}

await t("issue/verify roundtrip", async () => {
  const tok = await issueVerifyEmailToken("alice@example.com", 42);
  const p = await verifyVerifyEmailToken(tok);
  assert.equal(p.typ, "verify_email");
  assert.equal(p.email, "alice@example.com");
  assert.equal(String(p.sub), "42");
});

await t("email is normalised (lowercase) inside the token", async () => {
  const tok = await issueVerifyEmailToken("ALICE@Example.COM", 7);
  const p = await verifyVerifyEmailToken(tok);
  assert.equal(p.email, "alice@example.com");
});

await t("access token cannot pass as verify token", async () => {
  const accessTok = await issueAccessToken({ id: 1, email: "a@b.c", role: "user", name: "A", phone: "" });
  let threw = null;
  try { await verifyVerifyEmailToken(accessTok); }
  catch (e) { threw = e; }
  assert.ok(threw, "should have rejected access token");
});

await t("reset token cannot pass as verify token", async () => {
  const resetTok = await issueResetToken("a@b.c");
  let threw = null;
  try { await verifyVerifyEmailToken(resetTok); }
  catch (e) { threw = e; }
  assert.ok(threw, "should have rejected reset token");
});

await t("tampered token rejected", async () => {
  const tok = await issueVerifyEmailToken("alice@example.com", 9);
  const parts = tok.split(".");
  parts[2] = parts[2].slice(0, -2) + "AA";
  let threw = null;
  try { await verifyVerifyEmailToken(parts.join(".")); }
  catch (e) { threw = e; }
  assert.ok(threw, "should have rejected tampered token");
});

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`);
rmSync(tmp, { recursive: true, force: true });
process.exit(fail === 0 ? 0 : 1);

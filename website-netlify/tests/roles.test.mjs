/**
 * Unit tests for the RBAC role helpers (lib/roles.ts).
 *
 * Run with:  node tests/roles.test.mjs
 * Bundled with esbuild because the source is TypeScript.
 */
import { build } from "esbuild";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const tmp = mkdtempSync(join(tmpdir(), "maxton-roles-test-"));
mkdirSync(tmp, { recursive: true });
const entry = join(tmp, "entry.mjs");
writeFileSync(entry, `export * from "${process.cwd()}/netlify/functions/lib/roles.ts";\n`);

await build({
  entryPoints: [entry],
  outfile: join(tmp, "out.mjs"),
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  logLevel: "silent",
});

const m = await import(join(tmp, "out.mjs"));
const { ROLES, ALL_ROLES, hasRole, isAdmin, isDispatcher, isMechanic } = m;

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); console.log(`[PASS] ${name}`); pass++; }
  catch (e) { console.log(`[FAIL] ${name}:`, e.message); fail++; }
}

t("ROLES enum has 5 entries", () => assert.equal(Object.keys(ROLES).length, 5));
t("ALL_ROLES includes every role value", () => {
  assert.deepEqual(new Set(ALL_ROLES), new Set(["user","mechanic","dispatcher","admin","super_admin"]));
});
t("hasRole returns false for undefined input", () => assert.equal(hasRole(undefined, [ROLES.ADMIN]), false));
t("hasRole returns false when role not in allowed set", () => assert.equal(hasRole("user", [ROLES.ADMIN]), false));
t("hasRole returns true when role matches", () => assert.equal(hasRole("user", [ROLES.CUSTOMER]), true));
t("isAdmin true for admin", () => assert.equal(isAdmin("admin"), true));
t("isAdmin true for super_admin", () => assert.equal(isAdmin("super_admin"), true));
t("isAdmin false for user", () => assert.equal(isAdmin("user"), false));
t("isAdmin false for mechanic", () => assert.equal(isAdmin("mechanic"), false));
t("isDispatcher true for dispatcher", () => assert.equal(isDispatcher("dispatcher"), true));
t("isDispatcher true for admin (escalation)", () => assert.equal(isDispatcher("admin"), true));
t("isDispatcher true for super_admin (escalation)", () => assert.equal(isDispatcher("super_admin"), true));
t("isDispatcher false for mechanic", () => assert.equal(isDispatcher("mechanic"), false));
t("isMechanic true only for mechanic", () => {
  assert.equal(isMechanic("mechanic"), true);
  assert.equal(isMechanic("admin"), false);
  assert.equal(isMechanic("user"), false);
});

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`);
process.exit(fail === 0 ? 0 : 1);

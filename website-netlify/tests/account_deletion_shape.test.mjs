/**
 * Account-deletion feature — structural / smoke tests.
 * No DB required. Verifies:
 *   - Schema exports accountDeletionRequests with the expected columns
 *   - Migration SQL is idempotent (`CREATE TABLE IF NOT EXISTS`)
 *   - Netlify functions exist and export a handler
 *   - netlify.toml has the required redirects
 */
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = join(process.cwd());
let pass = 0;
let fail = 0;
function t(name, fn) {
  try {
    fn();
    console.log("  PASS ", name);
    pass++;
  } catch (e) {
    console.log("  FAIL ", name, "-", e.message);
    fail++;
  }
}

// ── 1. Migration file exists + is idempotent ──────────────────────────────
console.log("[1] account_deletion_requests migration");
{
  const mig = join(root, "netlify/database/migrations/20260703180000_account_deletion_requests/migration.sql");
  t("migration file exists", () => assert.ok(existsSync(mig)));
  const sql = readFileSync(mig, "utf8");
  t("idempotent CREATE TABLE IF NOT EXISTS", () => assert.match(sql, /CREATE TABLE IF NOT EXISTS "account_deletion_requests"/));
  t("has status column with default pending", () => assert.match(sql, /"status" text DEFAULT 'pending' NOT NULL/));
  t("has index on status", () => assert.match(sql, /acct_del_status_idx/));
  t("has index on email", () => assert.match(sql, /acct_del_email_idx/));
}

// ── 2. Schema exports ────────────────────────────────────────────────────
console.log("[2] schema.ts exports");
{
  const schema = readFileSync(join(root, "db/schema.ts"), "utf8");
  t("exports accountDeletionRequests", () => assert.match(schema, /export const accountDeletionRequests = pgTable/));
  t("has user_id column", () => assert.match(schema, /userId: integer\("user_id"\)/));
  t("has status column", () => assert.match(schema, /status: text\("status"\)\.notNull\(\)\.default\("pending"\)/));
}

// ── 3. Netlify functions exist ──────────────────────────────────────────
console.log("[3] Netlify functions");
{
  const files = {
    request: "netlify/functions/account-deletion-request.mts",
    admin: "netlify/functions/admin-deletion-requests.mts",
    self: "netlify/functions/users-delete-me.mts",
    email: "netlify/functions/lib/email.ts",
  };
  for (const [name, rel] of Object.entries(files)) {
    t(`${name} function exists`, () => assert.ok(existsSync(join(root, rel))));
  }

  const req = readFileSync(join(root, files.request), "utf8");
  t("public request wrapped in wrapHandler", () => assert.match(req, /export const handler = wrapHandler\(inner\)/));
  t("public request has honeypot", () => assert.match(req, /honeypot/i));
  t("public request rate-limited", () => assert.match(req, /rateLimit\(/));
  t("public request rejects non-POST", () => assert.match(req, /methodNotAllowed\(\)/));

  const admin = readFileSync(join(root, files.admin), "utf8");
  t("admin function checks admin role", () => assert.match(admin, /ADMIN_ROLES/));
  t("admin function supports approve", () => assert.match(admin, /"approve"/));
  t("admin function supports reject", () => assert.match(admin, /"reject"/));
  t("admin function audit-logs actions", () => assert.match(admin, /logAdminAction/));

  const self = readFileSync(join(root, files.self), "utf8");
  t("self-delete requires password re-verify", () => assert.match(self, /bcryptComparePassword/));
  t("self-delete rate-limited", () => assert.match(self, /rateLimit\(/));
  t("self-delete anonymises bookings", () => assert.match(self, /update\(schema\.bookings\)/));
  t("self-delete anonymises quotes", () => assert.match(self, /update\(schema\.quoteRequests\)/));
  t("self-delete hard-deletes vehicles", () => assert.match(self, /delete\(schema\.vehicles\)/));
  t("self-delete hard-deletes user row", () => assert.match(self, /delete\(schema\.users\)/));
  t("self-delete emails confirmation", () => assert.match(self, /sendEmail\(/));

  const email = readFileSync(join(root, files.email), "utf8");
  t("email helper never throws", () => assert.match(email, /try \{[\s\S]*catch/));
  t("email helper falls back to console when SendGrid unset", () => assert.match(email, /console\.info\("\[email:console\]"/));
}

// ── 4. netlify.toml has the redirects ───────────────────────────────────
console.log("[4] netlify.toml redirects");
{
  const toml = readFileSync(join(root, "netlify.toml"), "utf8");
  t("DELETE /api/users/me → users-delete-me", () => assert.match(toml, /from = "\/api\/users\/me"[\s\S]*?to = "\/\.netlify\/functions\/users-delete-me"/));
  t("DELETE /api/account/delete → users-delete-me", () => assert.match(toml, /from = "\/api\/account\/delete"[\s\S]*?to = "\/\.netlify\/functions\/users-delete-me"/));
  t("/api/account/deletion-request routed", () => assert.match(toml, /from = "\/api\/account\/deletion-request"[\s\S]*?to = "\/\.netlify\/functions\/account-deletion-request"/));
  t("/api/admin/deletion-requests routed", () => assert.match(toml, /from = "\/api\/admin\/deletion-requests"[\s\S]*?to = "\/\.netlify\/functions\/admin-deletion-requests"/));
}

// ── 5. Public /delete-account page + Privacy Policy exist ──────────────
console.log("[5] Public pages");
{
  t("/delete-account page exists", () => assert.ok(existsSync(join(root, "app/delete-account/page.tsx"))));
  t("/privacy-policy page exists", () => assert.ok(existsSync(join(root, "app/privacy-policy/page.tsx"))));
  t("/admin/deletion-requests page exists", () => assert.ok(existsSync(join(root, "app/admin/deletion-requests/page.tsx"))));

  const priv = readFileSync(join(root, "app/privacy-policy/page.tsx"), "utf8");
  t("Privacy Policy has account-deletion anchor", () => assert.match(priv, /id="account-deletion"/));
  t("Privacy Policy explains retention timeframe", () => assert.match(priv, /72 hours/));

  const del = readFileSync(join(root, "app/delete-account/page.tsx"), "utf8");
  t("delete-account page hits DELETE /api/users/me", () => assert.match(del, /"\/api\/users\/me".*method: "DELETE"/s));
  t("delete-account page posts to public request endpoint", () => assert.match(del, /"\/api\/account\/deletion-request"/));
  t("delete-account page has honeypot", () => assert.match(del, /position: "absolute", left: "-10000px"/));
}

console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`);
process.exit(fail === 0 ? 0 : 1);

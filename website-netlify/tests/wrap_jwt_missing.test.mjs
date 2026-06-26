/**
 * Iteration 9 — verify wrapHandler classification for the JWT-secret missing
 * case. Bundles wrap.ts with auth.ts deps inlined and invokes the wrapped
 * handler directly so we don't need a running Postgres / netlify cli.
 */
import { build } from "esbuild";
import { writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
// Resolve project paths relative to this file so the test runs regardless of
// where the repo is checked out (e.g. /app or /opt/build/repo).
const projectRoot = dirname(here); // website-netlify/
const repoRoot = dirname(projectRoot);
const libDir = join(projectRoot, "netlify/functions/lib");
const reportDir = join(repoRoot, "test_reports/pytest");
const tmp = join(here, ".tmp-bundle");
mkdirSync(tmp, { recursive: true });

// Tiny shim handler that exercises the actual JWT secret path.
const shimSrc = `
import { issueAccessToken } from ${JSON.stringify(join(libDir, "auth.ts"))};
import { wrapHandler } from ${JSON.stringify(join(libDir, "wrap.ts"))};

const inner = async () => {
  // Force the missing-secret path inside auth.ts.
  await issueAccessToken({ id: 1, email: "x@y.com", role: "user" });
  return { statusCode: 200, body: "{}" };
};

export const handler = wrapHandler(inner);
`;
const shimPath = join(tmp, "shim.ts");
writeFileSync(shimPath, shimSrc);

const outFile = join(tmp, "shim.bundle.mjs");

let pass = 0, fail = 0;
const results = [];
function assert(name, cond, detail = "") {
  if (cond) { pass++; console.log(`  PASS  ${name}`); results.push({ name, ok: true }); }
  else { fail++; console.log(`  FAIL  ${name} ${detail}`); results.push({ name, ok: false, detail }); }
}

async function main() {
  await build({
    entryPoints: [shimPath],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    packages: "external",
    logLevel: "error",
  });

  for (const n of ["JWT_SECRET", "AUTH_SECRET", "NEXTAUTH_SECRET", "JWT_REFRESH_SECRET", "JWT_RESET_SECRET", "COOKIE_SECURE"]) {
    delete process.env[n];
  }

  const mod = await import(pathToFileURL(outFile).href);
  const handler = mod.handler;

  console.log("\n[wrapHandler] JWT-secret missing -> 503 service_misconfigured");
  const event = { httpMethod: "POST", headers: {}, body: "{}" };
  const res = await handler(event, {}, () => undefined);
  assert("status is 503", res.statusCode === 503, `got ${res.statusCode}`);
  const body = JSON.parse(res.body);
  assert("body.ok is false", body.ok === false);
  assert("body.error is service_misconfigured", body.error === "service_misconfigured", `got ${body.error}`);
  assert(
    "detail mentions JWT_SECRET / AUTH_SECRET / NEXTAUTH_SECRET",
    typeof body.detail === "string" &&
      /JWT_SECRET/.test(body.detail) &&
      /AUTH_SECRET/.test(body.detail) &&
      /NEXTAUTH_SECRET/.test(body.detail),
    `actual detail: ${body.detail}`,
  );

  // COOKIE_SECURE=true used to suppress detail leakage for all errors. We now
  // intentionally always expose detail for "service_misconfigured" since the
  // variable NAME (not value) is required for operators to fix a broken deploy.
  console.log("\n[wrapHandler] COOKIE_SECURE=true -> service_misconfigured detail still exposed");
  process.env.COOKIE_SECURE = "true";
  const res2 = await handler(event, {}, () => undefined);
  const body2 = JSON.parse(res2.body);
  assert("prod: status still 503", res2.statusCode === 503);
  assert(
    "prod: service_misconfigured detail still surfaces var names",
    typeof body2.detail === "string" && /JWT_SECRET/.test(body2.detail),
    `actual: ${body2.detail}`,
  );
  delete process.env.COOKIE_SECURE;

  console.log(`\n=== Result: ${pass} passed, ${fail} failed ===`);
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(
    join(reportDir, "iter9_wrap_secret.json"),
    JSON.stringify({ pass, fail, tests: results }, null, 2),
  );
  process.exit(fail === 0 ? 0 : 1);
}

main().catch((e) => { console.error("Crashed:", e); process.exit(2); });

/**
 * Drizzle client backed by the Netlify Database (managed Postgres).
 *
 * Lazy-initialised so that a missing connection string env var becomes a
 * runtime error inside the handler (caught by `wrapHandler` -> friendly
 * 503 JSON) instead of a module-import crash that bubbles up as a raw 502.
 *
 * IMPORTANT: Netlify Database (the 2026 native primitive) injects the
 * connection string as `NETLIFY_DATABASE_URL`, NOT `NETLIFY_DB_URL`.
 * However the `drizzle-orm/netlify-db` driver (and `@netlify/database`)
 * only auto-reads `NETLIFY_DB_URL`. To bridge both, we resolve the URL
 * ourselves and pass it explicitly via the `connection` config option.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { drizzle } from "drizzle-orm/netlify-db";
import * as schema from "./schema.js";

// We type `db` loosely with `any` because drizzle/netlify-db returns a union
// type that doesn't play nicely with a `let _client: typeof drizzle return`.
// Every caller passes through Drizzle's type-checked query builders anyway.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null;

/**
 * Resolve the Postgres connection string from any of the env vars Netlify
 * (or a user-managed Neon/Postgres instance) might inject. Order of precedence:
 *   1. NETLIFY_DATABASE_URL           -- 2026 native Netlify Database (GA)
 *   2. NETLIFY_DATABASE_URL_UNPOOLED  -- unpooled fallback
 *   3. NETLIFY_DB_URL                 -- legacy / drizzle-orm netlify-db default
 *   4. DATABASE_URL                   -- generic external Postgres
 *
 * IMPORTANT: we return the first *valid-looking* URL, not merely the first one
 * that is set. `netlify dev` injects a local stub for `NETLIFY_DB_URL`
 * (e.g. `postgres://localhost:5432/...`, no `user:pass@host`) that the Neon
 * driver rejects with "connection string format ... should be postgresql://
 * user:password@host.tld/dbname". Skipping over a credential-less stub lets a
 * real connection string in another variable win instead of being shadowed.
 *
 * CRITICAL: on deployed Netlify Functions the managed-database credentials are
 * injected into the runtime `Netlify.env` store, NOT into `process.env`. Reading
 * only `process.env` (as the raw `drizzle-orm/netlify-db` adapter does) therefore
 * finds nothing in production and every query fails with "Missing env var". We
 * read each candidate through `Netlify.env` first and fall back to `process.env`
 * (which is what `netlify dev` and ordinary site env vars populate locally).
 */
const VALID_PG_URL = /^postgres(ql)?:\/\/[^@\s/]+@[^\s/]+/i;

/**
 * Read an env var from the Netlify runtime store (`globalThis.Netlify.env`,
 * where the platform places managed-database credentials) before falling back
 * to `process.env`.
 */
function readRuntimeEnv(name: string): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const netlifyEnv = (globalThis as any).Netlify?.env;
  const fromNetlify = typeof netlifyEnv?.get === "function" ? netlifyEnv.get(name) : undefined;
  return fromNetlify ?? process.env[name];
}

export function resolveDatabaseUrl(): string {
  const candidates = [
    readRuntimeEnv("NETLIFY_DATABASE_URL"),
    readRuntimeEnv("NETLIFY_DATABASE_URL_UNPOOLED"),
    readRuntimeEnv("NETLIFY_DB_URL"),
    readRuntimeEnv("DATABASE_URL"),
  ].filter((v): v is string => !!v);

  // Prefer a fully-formed URL (with credentials + host) over a local stub.
  const valid = candidates.find((v) => VALID_PG_URL.test(v));
  if (valid) return valid;

  // No well-formed URL found: return the first set value (if any) so the
  // driver surfaces a precise format error rather than a generic "missing".
  return candidates[0] ?? "";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getClient(): any {
  if (_client) return _client;
  const connectionString = resolveDatabaseUrl();
  if (!connectionString) {
    throw new Error(
      "Missing env var: NETLIFY_DATABASE_URL (or NETLIFY_DB_URL). " +
      "Provision a Netlify Database (Netlify Dashboard \u2192 Site \u2192 Database) " +
      "or set NETLIFY_DATABASE_URL to a Postgres connection string.",
    );
  }
  // Pass connection string explicitly so the driver does NOT depend on
  // `process.env.NETLIFY_DB_URL` being set (Netlify's native DB primitive
  // exports `NETLIFY_DATABASE_URL`, not `NETLIFY_DB_URL`).
  _client = drizzle({ connection: connectionString, schema });
  return _client;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db: any = new Proxy({}, {
  get(_t, prop) {
    const client = getClient();
    const value = client[prop];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export { schema };

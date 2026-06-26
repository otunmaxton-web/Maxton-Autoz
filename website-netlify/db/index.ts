/**
 * Drizzle client backed by Postgres.
 *
 * Lazy-initialised so that a missing connection string env var becomes a
 * runtime error inside the handler (caught by `wrapHandler` -> friendly
 * 503 JSON) instead of a module-import crash that bubbles up as a raw 502.
 *
 * IMPORTANT: We use `drizzle-orm/node-postgres` (TCP via `pg`) instead of
 * `drizzle-orm/netlify-db` (Neon HTTP). The Netlify HTTP driver was throwing
 * "Error connecting to database: TypeError: fetch failed" against Netlify's
 * managed Postgres when invoked from the Lambda runtime. The TCP `pg` driver
 * works against ANY Postgres (Neon, Supabase, RDS, self-hosted, ...) and is
 * the runtime that `@netlify/database` falls back to via `NETLIFY_DB_DRIVER=server`.
 *
 * Netlify Database (the 2026 native primitive) injects the connection string
 * as `NETLIFY_DATABASE_URL`. We accept that, plus a few legacy / alternate
 * names, so the same code works against an externally-managed Postgres too.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

// We type `db` loosely with `any` because drizzle returns a union type that
// doesn't play nicely with our Proxy wrapper. Every caller goes through
// Drizzle's type-checked query builders anyway.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null;
let _pool: pg.Pool | null = null;

/**
 * Resolve the Postgres connection string from any of the env vars Netlify
 * (or a user-managed Postgres instance) might inject. Order of precedence:
 *   1. NETLIFY_DATABASE_URL           -- 2026 native Netlify Database (GA)
 *   2. NETLIFY_DATABASE_URL_UNPOOLED  -- unpooled fallback (better for long ops)
 *   3. NETLIFY_DB_URL                 -- legacy / drizzle-orm netlify-db default
 *   4. DATABASE_URL                   -- generic external Postgres
 *
 * IMPORTANT: we return the first *valid-looking* URL, not merely the first one
 * that is set. `netlify dev` injects a local stub for `NETLIFY_DB_URL` that the
 * driver rejects. Skipping over a credential-less stub lets a real connection
 * string in another variable win instead of being shadowed.
 *
 * Reads via `globalThis.Netlify.env` first (where Functions 2.0 / Edge expose
 * managed-database credentials) then falls back to `process.env` (where classic
 * Lambda + Next.js see ordinary site env vars).
 */
const VALID_PG_URL = /^postgres(ql)?:\/\/[^@\s/]+@[^\s/]+/i;

function readRuntimeEnv(name: string): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const netlifyEnv = (globalThis as any).Netlify?.env;
  const fromNetlify = typeof netlifyEnv?.get === "function" ? netlifyEnv.get(name) : undefined;
  return (fromNetlify ?? process.env[name])?.trim();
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
  // node-postgres Pool over TCP. Netlify Functions are long-running enough that
  // a single Pool per cold-start works. We let the platform reap idle conns.
  _pool = new pg.Pool({
    connectionString,
    // Neon / Netlify Database require SSL. Setting rejectUnauthorized=false
    // lets us trust the platform-managed cert without bundling the Neon CA.
    ssl: /\bsslmode=require\b/i.test(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
  _client = drizzle({ client: _pool, schema });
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

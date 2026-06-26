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

/** Env var names we will probe, in priority order. Used both for resolution
 * AND for the public preflight endpoint (env var NAMES are not secrets). */
export const DB_URL_ENV_NAMES = [
  "NETLIFY_DATABASE_URL",
  "NETLIFY_DATABASE_URL_UNPOOLED",
  "NETLIFY_DB_URL",
  "POSTGRES_URL",
  "PG_CONNECTION_STRING",
  "DATABASE_URL",
];

function readRuntimeEnv(name: string): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const netlifyEnv = (globalThis as any).Netlify?.env;
  const fromNetlify = typeof netlifyEnv?.get === "function" ? netlifyEnv.get(name) : undefined;
  return (fromNetlify ?? process.env[name])?.trim();
}

/** Safe debug snapshot of every candidate var: which are set, valid, where they
 * came from, and the host portion only (host is not a secret; user:pass is). */
export type EnvProbe = { name: string; present: boolean; valid: boolean; source: "Netlify.env" | "process.env" | null; host: string | null; length: number };

export function probeDbEnv(): EnvProbe[] {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const netlifyEnv = (globalThis as any).Netlify?.env;
  return DB_URL_ENV_NAMES.map((name) => {
    const fromNetlify = typeof netlifyEnv?.get === "function" ? netlifyEnv.get(name) : undefined;
    const fromProcess = process.env[name];
    const raw = (fromNetlify ?? fromProcess)?.trim() ?? "";
    let host: string | null = null;
    if (raw) {
      try { host = new URL(raw).host || null; } catch { /* malformed */ }
    }
    return {
      name,
      present: !!raw,
      valid: VALID_PG_URL.test(raw),
      source: fromNetlify ? "Netlify.env" : (fromProcess ? "process.env" : null),
      host,
      length: raw.length,
    };
  });
}

/** Selected var (name + safe metadata) — what `resolveDatabaseUrl` actually picked. */
export function selectedDbEnv(): { name: string; host: string | null; database: string | null } | null {
  const probes = probeDbEnv();
  const winner = probes.find((p) => p.valid) ?? probes.find((p) => p.present);
  if (!winner) return null;
  const raw = readRuntimeEnv(winner.name) ?? "";
  let host: string | null = null;
  let database: string | null = null;
  try { const u = new URL(raw); host = u.host || null; database = (u.pathname || "/").replace(/^\//, "") || null; } catch { /* */ }
  return { name: winner.name, host, database };
}

export function resolveDatabaseUrl(): string {
  const candidates = DB_URL_ENV_NAMES.map(readRuntimeEnv).filter((v): v is string => !!v);
  const valid = candidates.find((v) => VALID_PG_URL.test(v));
  if (valid) return valid;
  return candidates[0] ?? "";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getClient(): any {
  if (_client) return _client;
  const connectionString = resolveDatabaseUrl();
  if (!connectionString) {
    const probe = probeDbEnv().map((p) => `${p.name}=${p.present ? "SET" : "absent"}`).join(", ");
    throw new Error(
      `Missing env var: any of ${DB_URL_ENV_NAMES.join(", ")}. ` +
      `Probe at runtime -> [${probe}]. ` +
      `Provision a Netlify Database (Netlify Dashboard \u2192 Site \u2192 Database) ` +
      `and ensure the connection string is set in Site configuration -> Environment variables.`,
    );
  }
  const sel = selectedDbEnv();
  console.log(`[auth-db] selected env=${sel?.name} host=${sel?.host} database=${sel?.database} length=${connectionString.length}`);
  _pool = new pg.Pool({
    connectionString,
    ssl: /\bsslmode=require\b/i.test(connectionString)
      ? { rejectUnauthorized: false }
      : undefined,
    // Conservative defaults tuned for Netlify classic Lambda (concurrent invocations
    // share a single pool per cold-start). 5 connections covers typical bursts;
    // most Neon free tiers cap at 50 concurrent connections.
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // Server-side statement timeout: kill any query running >8s. Prevents a
    // runaway query from holding the connection past the Lambda's 10s budget.
    statement_timeout: 8_000,
    query_timeout: 8_000,
  });
  _pool.on("error", (err) => console.error("[auth-db] pool error:", err));
  _client = drizzle({ client: _pool, schema });
  return _client;
}

/** Cached SELECT 1 result (5 second TTL) so /api/db-preflight and other ops
 * endpoints don't hammer the database on every poll. */
let _lastTest: { at: number; result: Awaited<ReturnType<typeof runSelfTest>> } | null = null;
const SELF_TEST_TTL_MS = 5_000;

async function runSelfTest(): Promise<{ ok: true; ms: number; selected: ReturnType<typeof selectedDbEnv> } | { ok: false; error: string; code?: string; selected: ReturnType<typeof selectedDbEnv> }> {
  const selected = selectedDbEnv();
  if (!selected) return { ok: false, error: "no_database_url_env_var_set", selected };
  const t0 = Date.now();
  try {
    getClient();
    if (!_pool) throw new Error("pool not initialized");
    await _pool.query("SELECT 1 AS ok");
    return { ok: true, ms: Date.now() - t0, selected };
  } catch (err) {
    const e = err as { message?: string; code?: string };
    return { ok: false, error: e.message ?? String(err), code: e.code, selected };
  }
}

/** Run `SELECT 1` against the pool, cached for 5 seconds. */
export async function selfTest(): Promise<Awaited<ReturnType<typeof runSelfTest>>> {
  if (_lastTest && Date.now() - _lastTest.at < SELF_TEST_TTL_MS) {
    return _lastTest.result;
  }
  const result = await runSelfTest();
  _lastTest = { at: Date.now(), result };
  return result;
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

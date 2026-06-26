/**
 * GET /api/db-preflight
 *
 * Public ops endpoint that surfaces the runtime database env-var resolution.
 *
 * SAFE TO EXPOSE PUBLICLY because:
 *   - Only returns env-var NAMES, not values
 *   - Returns the host portion of the URL (host is not a secret; user:pass is)
 *   - Returns database name (not a secret either)
 *   - Runs `SELECT 1` and reports the SQLSTATE on failure
 *
 * Existence of this endpoint is the operator's single source of truth when
 * production auth is broken. Disable / remove once auth is stable.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { CORS, jsonResponse, methodNotAllowed, preflightOk } from "./lib/auth";
import { probeDbEnv, selectedDbEnv, selfTest } from "../../db/index.js";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const env_probes = probeDbEnv();
  const selected = selectedDbEnv();
  const test = await selfTest();

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", ...CORS },
    body: JSON.stringify({
      ok: test.ok,
      runtime: {
        node: process.version,
        netlify_env_accessor_available: typeof (globalThis as unknown as { Netlify?: { env?: unknown } }).Netlify?.env === "object",
        // Helps prove the function is in a "live" execution context, not cached.
        timestamp: new Date().toISOString(),
      },
      env_probes,
      selected,
      select_1: test.ok
        ? { ok: true, ms: test.ms }
        : { ok: false, error: test.error, code: test.code },
    }, null, 2),
  };
};

export const handler = wrapHandler(inner);

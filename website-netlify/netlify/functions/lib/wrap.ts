/**
 * Shared HTTP wrapper that catches any uncaught error thrown inside an auth
 * Netlify Function and returns a clean JSON response instead of a raw 502.
 *
 * Particularly important for the "Missing env var" case: without this wrapper
 * the function would crash with a Lambda runtime error and the frontend would
 * see HTML, falling back to the generic "Something went wrong" message.
 */
import type { Handler, HandlerEvent, HandlerResponse } from "@netlify/functions";
import { CORS } from "./auth";

function errorText(err: unknown): string {
  // Drizzle wraps the underlying Postgres/neon error: `err.message` is just
  // "Failed query: ..." while the real SQLSTATE / "permission denied" text
  // lives on `err.cause`. Walk the cause chain so classify() sees all of it.
  const parts: string[] = [];
  let cur: unknown = err;
  let depth = 0;
  while (cur && depth < 6) {
    const e = cur as { message?: string; cause?: unknown; code?: string };
    if (e.message) parts.push(e.message);
    if (e.code) parts.push(String(e.code));
    cur = e.cause;
    depth += 1;
  }
  return parts.join(" | ") || String(err);
}

import { log, redact } from "./logger";

function classify(err: unknown): { status: number; error: string; detail?: string } {
  const msg = errorText(err);
  if (/^Missing env var:/.test(msg)) {
    return { status: 503, error: "service_misconfigured", detail: msg };
  }
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|Connection terminated|too many connections|server selection timed out/i.test(msg)) {
    return { status: 503, error: "database_unavailable", detail: msg };
  }
  // Postgres unique-violation (SQLSTATE 23505).
  if (/duplicate key value|23505/.test(msg)) {
    return { status: 409, error: "duplicate" };
  }
  // Read-only role / insufficient privilege (SQLSTATE 42501). Surfaces clearly
  // when the app is connected with a read-only database role instead of the
  // read-write Netlify Database connection string (NETLIFY_DATABASE_URL).
  if (/permission denied|42501|read-only|cannot execute .* in a read-only/i.test(msg)) {
    return { status: 503, error: "database_unavailable", detail: msg };
  }
  return { status: 500, error: "internal_error", detail: msg.slice(0, 600) };
}

export function wrapHandler(inner: Handler): Handler {
  return async (event: HandlerEvent, ctx) => {
    try {
      const res = await inner(event, ctx, () => undefined);
      return res ?? { statusCode: 204, headers: CORS, body: "" };
    } catch (err) {
      const c = classify(err);
      log.error(`uncaught ${c.error}`, { event, error: redact(c.detail || String(err)) });
      const body: Record<string, unknown> = { ok: false, error: c.error };
      // Disclosure policy:
      //  - service_misconfigured  : always expose detail (var NAME is not a secret;
      //                              operator needs it to fix a broken deploy)
      //  - database_unavailable   : always expose detail (SQLSTATE / host info,
      //                              not credentials)
      //  - internal_error         : ONLY expose detail outside production
      //                              (could be schema / query info we'd rather
      //                              not leak)
      const isProd = process.env.NODE_ENV === "production"
        || (process.env.NETLIFY && process.env.NODE_ENV !== "development");
      if (c.detail) {
        const exposeAlways = c.error === "service_misconfigured"
          || c.error === "database_unavailable";
        if (exposeAlways || !isProd) {
          body.detail = c.detail;
        }
      }
      const res: HandlerResponse = {
        statusCode: c.status,
        headers: { "Content-Type": "application/json", ...CORS },
        body: JSON.stringify(body),
      };
      return res;
    }
  };
}

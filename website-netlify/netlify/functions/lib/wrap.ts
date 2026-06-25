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

function classify(err: unknown): { status: number; error: string; detail?: string } {
  const msg = String((err as { message?: string })?.message ?? err);
  if (/^Missing env var:/.test(msg)) {
    return { status: 503, error: "service_misconfigured", detail: msg };
  }
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|Connection terminated|too many connections|server selection timed out/i.test(msg)) {
    return { status: 503, error: "database_unavailable", detail: msg };
  }
  // Postgres unique-violation (SQLSTATE 23505) or legacy Mongo dup key.
  if (/duplicate key value|23505|E11000 duplicate key/.test(msg)) {
    return { status: 409, error: "duplicate" };
  }
  return { status: 500, error: "internal_error", detail: msg.slice(0, 200) };
}

export function wrapHandler(inner: Handler): Handler {
  return async (event: HandlerEvent, ctx) => {
    try {
      const res = await inner(event, ctx, () => undefined);
      return res ?? { statusCode: 204, headers: CORS, body: "" };
    } catch (err) {
      const c = classify(err);
      console.error(`[auth] uncaught ${c.error}:`, err);
      const body: Record<string, unknown> = { ok: false, error: c.error };
      // Only expose detail in non-prod (when COOKIE_SECURE isn't true).
      if (process.env.COOKIE_SECURE !== "true" && c.detail) body.detail = c.detail;
      const res: HandlerResponse = {
        statusCode: c.status,
        headers: { "Content-Type": "application/json", ...CORS },
        body: JSON.stringify(body),
      };
      return res;
    }
  };
}

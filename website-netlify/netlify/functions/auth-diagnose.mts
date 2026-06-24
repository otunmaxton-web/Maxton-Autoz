/**
 * GET /api/auth/diagnose -- system health check for the auth subsystem.
 * Gated by ADMIN_SEED_SECRET (same shared secret used to seed admin) so it can't
 * be probed publicly.
 *
 *   curl -s "<site>/api/auth/diagnose" -H "x-seed-secret: <ADMIN_SEED_SECRET>"
 *
 * Returns a JSON object enumerating which env vars are present, whether the
 * MongoDB connection succeeds, and whether the admin account currently exists.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { CORS, env, getDb, header, jsonResponse, methodNotAllowed, preflightOk } from "./lib/auth";

function has(name: string): boolean {
  return Boolean(process.env[name] && String(process.env[name]).length > 0);
}

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  // Auth gate: only call this with the seed secret.
  let expected: string;
  try { expected = env("ADMIN_SEED_SECRET"); } catch {
    return jsonResponse(500, { ok: false, error: "seed_disabled", missing: ["ADMIN_SEED_SECRET"] });
  }
  const provided = header(event, "x-seed-secret") || event.queryStringParameters?.secret || "";
  if (provided !== expected) {
    return jsonResponse(401, { ok: false, error: "unauthorized" });
  }

  const env_checks = {
    MONGODB_URI: has("MONGODB_URI"),
    MONGODB_DB: has("MONGODB_DB"),
    JWT_SECRET: has("JWT_SECRET"),
    JWT_REFRESH_SECRET: has("JWT_REFRESH_SECRET"),
    JWT_RESET_SECRET: has("JWT_RESET_SECRET"),
    ADMIN_SEED_SECRET: has("ADMIN_SEED_SECRET"),
    ADMIN_SEED_PASSWORD: has("ADMIN_SEED_PASSWORD"),
    ADMIN_EMAIL: has("ADMIN_EMAIL"),
  };
  const missing = Object.entries(env_checks).filter(([, v]) => !v).map(([k]) => k);

  let mongo_ok = false;
  let admin_exists = false;
  let admin_role: string | null = null;
  let total_users = 0;
  let mongo_error: string | null = null;

  if (env_checks.MONGODB_URI) {
    try {
      const db = await getDb();
      mongo_ok = true;
      total_users = await db.collection("users").countDocuments({});
      const adminEmail = (process.env.ADMIN_EMAIL || "admin@maxtonautoz.com").toLowerCase();
      const adminDoc = await db.collection("users").findOne({ email: adminEmail });
      if (adminDoc) {
        admin_exists = true;
        admin_role = String(adminDoc.role || "user");
      }
    } catch (err: any) {
      mongo_error = String(err?.message || err).slice(0, 240);
    }
  }

  const ready = (
    env_checks.MONGODB_URI &&
    env_checks.JWT_SECRET &&
    env_checks.JWT_REFRESH_SECRET &&
    mongo_ok &&
    admin_exists &&
    admin_role === "admin"
  );

  const hint = !env_checks.MONGODB_URI
    ? "Set MONGODB_URI on Netlify."
    : !mongo_ok
      ? `Mongo connection failed: ${mongo_error}`
      : !admin_exists
        ? "Run POST /api/auth/seed-admin with the same x-seed-secret to create the admin account."
        : admin_role !== "admin"
          ? `User exists but role='${admin_role}'. Re-run /api/auth/seed-admin to promote.`
          : "All systems go. Sign in at /login.";

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", ...CORS },
    body: JSON.stringify({
      ok: true, ready,
      env_checks, missing,
      mongo: { connected: mongo_ok, error: mongo_error, total_users },
      admin: { email: (process.env.ADMIN_EMAIL || "admin@maxtonautoz.com").toLowerCase(), exists: admin_exists, role: admin_role },
      hint,
    }, null, 2),
  };
};

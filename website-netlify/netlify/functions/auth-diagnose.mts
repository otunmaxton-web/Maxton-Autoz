/**
 * GET /api/auth/diagnose -- system health check for the auth subsystem.
 * Gated by ADMIN_SEED_SECRET so it can't be probed publicly.
 *
 *   curl -s "<site>/api/auth/diagnose" -H "x-seed-secret: <ADMIN_SEED_SECRET>"
 *
 * Returns a JSON object enumerating which env vars are present, whether the
 * Netlify Database connection succeeds, and whether the admin account exists.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { CORS, db, schema, env, header, jsonResponse, methodNotAllowed, preflightOk, eq, sql } from "./lib/auth";

function has(name: string): boolean {
  // Managed-database credentials live in the runtime `Netlify.env` store, not
  // process.env — check both so the report matches what the DB client actually sees.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const netlifyEnv = (globalThis as any).Netlify?.env;
  const fromNetlify = typeof netlifyEnv?.get === "function" ? netlifyEnv.get(name) : undefined;
  return Boolean((fromNetlify ?? process.env[name]) && String(fromNetlify ?? process.env[name]).length > 0);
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
    JWT_SECRET: has("JWT_SECRET") || has("AUTH_SECRET") || has("NEXTAUTH_SECRET"),
    JWT_REFRESH_SECRET: has("JWT_REFRESH_SECRET"),
    JWT_RESET_SECRET: has("JWT_RESET_SECRET"),
    NETLIFY_DATABASE_URL: has("NETLIFY_DATABASE_URL") || has("NETLIFY_DB_URL"),
    ADMIN_SEED_SECRET: has("ADMIN_SEED_SECRET"),
    ADMIN_SEED_PASSWORD: has("ADMIN_SEED_PASSWORD"),
    ADMIN_EMAIL: has("ADMIN_EMAIL"),
  };
  const missing = Object.entries(env_checks).filter(([, v]) => !v).map(([k]) => k);

  let db_ok = false;
  let db_writable = false;
  let admin_exists = false;
  let admin_role: string | null = null;
  let admin_must_change = false;
  let total_users = 0;
  let db_error: string | null = null;
  let write_error: string | null = null;

  const adminEmail = (process.env.ADMIN_EMAIL || "admin@maxtonautoz.com").toLowerCase();
  try {
    const countRows = await db.select({ c: sql<number>`count(*)::int` }).from(schema.users);
    total_users = Number(countRows[0]?.c ?? 0);
    db_ok = true;
    const rows = await db.select().from(schema.users).where(eq(schema.users.email, adminEmail)).limit(1);
    if (rows[0]) {
      admin_exists = true;
      admin_role = String(rows[0].role || "user");
      admin_must_change = !!rows[0].mustChangePassword;
    }
  } catch (err: any) {
    db_error = String(err?.message || err).slice(0, 240);
  }

  // Write probe: a read-only database role lets SELECT succeed but makes every
  // INSERT/UPDATE fail with "permission denied" — which is exactly what breaks
  // sign-up and login. A bare SELECT cannot detect that, so probe a real write
  // against the rate-limit table (then clean it up).
  if (db_ok) {
    const probeKey = "__diag_write_probe__";
    try {
      const now = new Date();
      await db
        .insert(schema.authAttempts)
        .values({ key: probeKey, count: 0, windowStart: now, expiresAt: new Date(now.getTime() + 60000), updatedAt: now })
        .onConflictDoUpdate({ target: schema.authAttempts.key, set: { updatedAt: now } });
      await db.delete(schema.authAttempts).where(eq(schema.authAttempts.key, probeKey));
      db_writable = true;
    } catch (err: any) {
      const cause = (err?.cause?.message || err?.cause || "");
      write_error = String(err?.message ? `${err.message} ${cause}` : err).slice(0, 240);
    }
  }

  const ready = (
    env_checks.JWT_SECRET &&
    env_checks.JWT_REFRESH_SECRET &&
    db_ok &&
    db_writable &&
    admin_exists &&
    admin_role === "admin"
  );

  const hint = !db_ok
    ? `Database connection failed: ${db_error}. Has a deploy been published so the database is provisioned and migrated?`
    : !db_writable
      ? `Database is read-only for this connection (${write_error}). The app is connected with a read-only role — set the read-write connection string (NETLIFY_DATABASE_URL) so sign-up and login can write.`
      : !admin_exists
        ? "Admin not found. The initial migration seeds it; re-deploy or POST /api/auth/seed-admin."
        : admin_role !== "admin"
          ? `User exists but role='${admin_role}'. Re-run /api/auth/seed-admin to promote.`
          : "All systems go. Sign in at /login.";

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", ...CORS },
    body: JSON.stringify({
      ok: true, ready,
      env_checks, missing,
      database: { connected: db_ok, writable: db_writable, error: db_error, write_error, total_users },
      admin: { email: adminEmail, exists: admin_exists, role: admin_role, must_change_password: admin_must_change },
      hint,
    }, null, 2),
  };
};

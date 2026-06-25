/**
 * Idempotent admin recovery lever. The default admin is also seeded by the
 * initial database migration, so this endpoint is only needed to reset a locked
 * account. Call with the x-seed-secret header (or {secret:"..."} body):
 *   curl -X POST <site>/api/auth/seed-admin -H 'x-seed-secret: <ADMIN_SEED_SECRET>'
 *
 * Behaviour:
 *  - If no user with ADMIN_EMAIL exists -> create it with role=admin + ADMIN_SEED_PASSWORD.
 *  - If the user exists                 -> set role=admin, reset password to ADMIN_SEED_PASSWORD,
 *                                          and clear refresh_token_hash (forces re-login).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  bcryptHashPassword, db, schema, env, header, jsonResponse, methodNotAllowed, parseBody, preflightOk, eq,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = parseBody<{ secret?: string }>(event) || {};
  const provided = header(event, "x-seed-secret") || body.secret || "";
  let expected: string;
  try { expected = env("ADMIN_SEED_SECRET"); } catch { return jsonResponse(500, { ok: false, error: "seed_disabled" }); }
  if (provided !== expected) return jsonResponse(401, { ok: false, error: "unauthorized" });

  let seedPassword: string;
  try { seedPassword = env("ADMIN_SEED_PASSWORD"); } catch { return jsonResponse(500, { ok: false, error: "missing_seed_password" }); }

  const email = (process.env.ADMIN_EMAIL || "admin@maxtonautoz.com").toLowerCase();
  const password_hash = await bcryptHashPassword(seedPassword);
  const existingRows = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  const existing = existingRows[0];

  if (existing) {
    await db
      .update(schema.users)
      .set({
        role: "admin",
        passwordHash: password_hash,
        refreshTokenHash: null,
        mustChangePassword: true,
        name: existing.name || "Maxton Admin",
      })
      .where(eq(schema.users.id, existing.id));
    console.log(`[auth] admin reset email=${email}`);
    return jsonResponse(200, { ok: true, created: false, reset: true, email });
  }

  await db.insert(schema.users).values({
    email,
    passwordHash: password_hash,
    role: "admin",
    name: "Maxton Admin",
    phone: "",
    mustChangePassword: true,
    refreshTokenHash: null,
  });
  console.log(`[auth] admin seeded email=${email}`);
  return jsonResponse(200, { ok: true, created: true, reset: false, email });
};

export const handler = wrapHandler(inner);

/**
 * Idempotent admin seed. Call once with x-seed-secret header (or {secret:"..."} body).
 *   curl -X POST <site>/api/auth/seed-admin -H 'x-seed-secret: <ADMIN_SEED_SECRET>'
 *
 * Behaviour:
 *  - If no user with ADMIN_EMAIL exists  -> create it with role=admin + ADMIN_SEED_PASSWORD.
 *  - If user exists                      -> ALWAYS set role=admin AND reset password to ADMIN_SEED_PASSWORD
 *                                           AND clear refresh_token_hash (forces re-login on other devices).
 *
 * This makes the seed endpoint a reliable "I locked myself out, fix admin login" lever.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { bcryptHashPassword, env, getDb, header, jsonResponse, methodNotAllowed, parseBody, preflightOk } from "./lib/auth";

export const handler: Handler = async (event: HandlerEvent) => {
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
  const db = await getDb();
  const users = db.collection("users");
  const password_hash = await bcryptHashPassword(seedPassword);
  const existing = await users.findOne({ email });

  if (existing) {
    // Reset role + password + nuke refresh tokens. Useful for "lost password" / first-time setup.
    await users.updateOne(
      { _id: existing._id },
      {
        $set: {
          role: "admin",
          password_hash,
          refresh_token_hash: null,
          name: existing.name || "Maxton Admin",
        },
      },
    );
    console.log(`[auth] admin reset email=${email}`);
    return jsonResponse(200, { ok: true, created: false, reset: true, email });
  }

  await users.insertOne({
    email,
    password_hash,
    role: "admin",
    name: "Maxton Admin",
    phone: "",
    created_at: new Date(),
    refresh_token_hash: null,
  });
  console.log(`[auth] admin seeded email=${email}`);
  return jsonResponse(200, { ok: true, created: true, reset: false, email });
};

/**
 * Idempotent admin seed. Call once with x-seed-secret header (or {secret:"..."} body).
 *   curl -X POST <site>/api/auth/seed-admin -H 'x-seed-secret: <ADMIN_SEED_SECRET>'
 * Will create admin@maxtonautoz.com if absent, or promote it to admin if it exists.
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

  const email = (process.env.ADMIN_EMAIL || "admin@maxtonautoz.com").toLowerCase();
  const db = await getDb();
  const users = db.collection("users");
  const existing = await users.findOne({ email });
  if (existing) {
    await users.updateOne({ _id: existing._id }, { $set: { role: "admin" } });
    return jsonResponse(200, { ok: true, created: false, email });
  }
  const seedPassword = env("ADMIN_SEED_PASSWORD");
  const password_hash = await bcryptHashPassword(seedPassword);
  await users.insertOne({
    email, password_hash, role: "admin",
    name: "Maxton Admin", phone: "",
    created_at: new Date(), refresh_token_hash: null,
  });
  console.log(`[auth] admin seeded email=${email}`);
  return jsonResponse(200, { ok: true, created: true, email });
};

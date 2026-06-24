/**
 * Admin: users CRUD-ish.
 *   GET /api/admin/users          -> list (max 200, basic search via ?q=)
 *   PATCH /api/admin/users?id=xxx -> { role: "user"|"admin" }
 *   DELETE /api/admin/users?id=xx -> remove user
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { ObjectId } from "mongodb";
import { CORS, getDb, jsonResponse, parseBody, preflightOk, requireAuth } from "./lib/auth";

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const db = await getDb();
  const users = db.collection("users");

  if (event.httpMethod === "GET") {
    const q = (event.queryStringParameters?.q || "").trim().toLowerCase();
    const filter = q
      ? { $or: [{ email: { $regex: q, $options: "i" } }, { name: { $regex: q, $options: "i" } }] }
      : {};
    const docs = await users.find(filter).sort({ created_at: -1 }).limit(200)
      .project({ password_hash: 0, refresh_token_hash: 0 }).toArray();
    return jsonResponse(200, {
      ok: true,
      users: docs.map((u: any) => ({
        id: String(u._id), email: u.email, name: u.name, phone: u.phone,
        role: u.role, created_at: u.created_at,
      })),
    });
  }

  if (event.httpMethod === "PATCH" || event.httpMethod === "PUT") {
    const id = event.queryStringParameters?.id || "";
    if (!ObjectId.isValid(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
    const body = parseBody<{ role?: string }>(event) || {};
    const role = String(body.role || "").trim();
    if (role !== "user" && role !== "admin") return jsonResponse(400, { ok: false, error: "invalid_role" });
    // Prevent demoting self if you'd be the last admin? Keep simple: just allow.
    if (id === auth.user._id.toString() && role !== "admin") {
      return jsonResponse(400, { ok: false, error: "cannot_demote_self" });
    }
    const r = await users.findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: { role } },
      { returnDocument: "after", projection: { password_hash: 0, refresh_token_hash: 0 } },
    );
    if (!r) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, {
      ok: true,
      user: { id: String(r._id), email: r.email, name: r.name, phone: r.phone, role: r.role, created_at: r.created_at },
    });
  }

  if (event.httpMethod === "DELETE") {
    const id = event.queryStringParameters?.id || "";
    if (!ObjectId.isValid(id)) return jsonResponse(400, { ok: false, error: "invalid_id" });
    if (id === auth.user._id.toString()) return jsonResponse(400, { ok: false, error: "cannot_delete_self" });
    const r = await users.deleteOne({ _id: new ObjectId(id) });
    if (!r.deletedCount) return jsonResponse(404, { ok: false, error: "not_found" });
    return jsonResponse(200, { ok: true, deleted: id });
  }

  return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
};

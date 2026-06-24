/**
 * GET /api/admin/logins
 *  ?limit=50 (max 200)
 *  Returns recent admin sign-in events (newest first).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { getDb, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const limit = Math.min(Number(event.queryStringParameters?.limit || 50) || 50, 200);
  const db = await getDb();
  const docs = await db.collection("admin_logins")
    .find({}).sort({ at: -1 }).limit(limit).toArray();

  return jsonResponse(200, {
    ok: true,
    logins: docs.map((d: any) => ({
      id: String(d._id),
      email: d.email,
      name: d.name,
      ip: d.ip,
      user_agent: d.user_agent,
      at: d.at,
    })),
  });
};

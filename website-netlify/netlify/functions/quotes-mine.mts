/**
 * GET /api/quotes/mine -- auth-gated list of quote requests owned by current user.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { getDb, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = auth.user._id.toString();

  const db = await getDb();
  const docs = await db.collection("quote_requests")
    .find({ $or: [{ user_id: userId }, { email: auth.user.email, user_id: { $exists: false } }] })
    .sort({ created_at: -1 })
    .limit(100)
    .toArray();

  const quotes = docs.map((d: any) => ({
    id: d.quote_id || String(d._id),
    service: d.service,
    vehicle: d.vehicle,
    description: d.description,
    photo_count: typeof d.photo_count === "number" ? d.photo_count : (Array.isArray(d.photos) ? d.photos.length : 0),
    status: d.status || "new",
    created_at: d.created_at,
    is_owned: d.user_id === userId,
  }));

  return jsonResponse(200, { ok: true, quotes });
};

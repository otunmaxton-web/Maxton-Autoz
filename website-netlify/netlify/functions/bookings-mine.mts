/**
 * GET /api/bookings/mine -- auth-gated list of bookings owned by current user.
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
  // Match by user_id (modern bookings) OR fall back to matching email for guest bookings the user has since claimed.
  const docs = await db.collection("bookings")
    .find({ $or: [{ user_id: userId }, { email: auth.user.email, user_id: { $exists: false } }] })
    .sort({ created_at: -1 })
    .limit(100)
    .toArray();

  const bookings = docs.map((d: any) => ({
    id: d.booking_id || String(d._id),
    service: d.service,
    vehicle: `${d.vehicle_make || ""} ${d.vehicle_model || ""} ${d.vehicle_year || ""}`.trim(),
    preferred_date: d.preferred_date,
    preferred_time: d.preferred_time,
    location: d.location,
    notes: d.notes,
    status: d.status || "pending",
    created_at: d.created_at,
    is_owned: d.user_id === userId,
  }));

  return jsonResponse(200, { ok: true, bookings });
};

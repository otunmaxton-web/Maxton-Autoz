/**
 * Admin: stats overview. GET /api/admin/stats
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { getDb, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const db = await getDb();
  const [users, bookings, quotes, vehicles, pendingBookings, newQuotes] = await Promise.all([
    db.collection("users").countDocuments({}),
    db.collection("bookings").countDocuments({}),
    db.collection("quote_requests").countDocuments({}),
    db.collection("vehicles").countDocuments({}),
    db.collection("bookings").countDocuments({ status: "pending" }),
    db.collection("quote_requests").countDocuments({ status: "new" }),
  ]);

  // Recent activity (last 5 of each)
  const [recentBookings, recentQuotes, recentUsers] = await Promise.all([
    db.collection("bookings").find({}).sort({ created_at: -1 }).limit(5).toArray(),
    db.collection("quote_requests").find({}).sort({ created_at: -1 }).limit(5).toArray(),
    db.collection("users").find({}).sort({ created_at: -1 }).limit(5).project({ password_hash: 0, refresh_token_hash: 0 }).toArray(),
  ]);

  return jsonResponse(200, {
    ok: true,
    counts: { users, bookings, quotes, vehicles, pending_bookings: pendingBookings, new_quotes: newQuotes },
    recent: {
      bookings: recentBookings.map((b: any) => ({
        id: b.booking_id || String(b._id), name: b.name, email: b.email, service: b.service,
        status: b.status, created_at: b.created_at,
      })),
      quotes: recentQuotes.map((q: any) => ({
        id: q.quote_id || String(q._id), name: q.name, email: q.email, service: q.service,
        status: q.status, created_at: q.created_at,
      })),
      users: recentUsers.map((u: any) => ({
        id: String(u._id), name: u.name, email: u.email, role: u.role, created_at: u.created_at,
      })),
    },
  });
};

/**
 * Admin: stats overview. GET /api/admin/stats
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

async function count(table: any, where?: any): Promise<number> {
  const q = db.select({ c: sql<number>`count(*)::int` }).from(table);
  const rows = where ? await q.where(where) : await q;
  return Number(rows[0]?.c ?? 0);
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const [users, bookings, quotes, vehicles, pendingBookings, newQuotes] = await Promise.all([
    count(schema.users),
    count(schema.bookings),
    count(schema.quoteRequests),
    count(schema.vehicles),
    count(schema.bookings, eq(schema.bookings.status, "pending")),
    count(schema.quoteRequests, eq(schema.quoteRequests.status, "new")),
  ]);

  const [recentBookings, recentQuotes, recentUsers] = await Promise.all([
    db.select().from(schema.bookings).orderBy(desc(schema.bookings.createdAt)).limit(5),
    db.select().from(schema.quoteRequests).orderBy(desc(schema.quoteRequests.createdAt)).limit(5),
    db.select({
      id: schema.users.id, name: schema.users.name, email: schema.users.email,
      role: schema.users.role, createdAt: schema.users.createdAt,
    }).from(schema.users).orderBy(desc(schema.users.createdAt)).limit(5),
  ]);

  // Aggregated breakdowns for dashboard charts (service slug + status + role).
  const [
    bookingsByServiceRows, bookingsByStatusRows,
    quotesByServiceRows, quotesByStatusRows, usersByRoleRows,
  ] = await Promise.all([
    db.select({ key: schema.bookings.service, c: sql<number>`count(*)::int` })
      .from(schema.bookings).groupBy(schema.bookings.service)
      .orderBy(sql`count(*) desc`).limit(8),
    db.select({ key: schema.bookings.status, c: sql<number>`count(*)::int` })
      .from(schema.bookings).groupBy(schema.bookings.status),
    db.select({ key: schema.quoteRequests.service, c: sql<number>`count(*)::int` })
      .from(schema.quoteRequests).groupBy(schema.quoteRequests.service)
      .orderBy(sql`count(*) desc`).limit(8),
    db.select({ key: schema.quoteRequests.status, c: sql<number>`count(*)::int` })
      .from(schema.quoteRequests).groupBy(schema.quoteRequests.status),
    db.select({ key: schema.users.role, c: sql<number>`count(*)::int` })
      .from(schema.users).groupBy(schema.users.role),
  ]);
  const toPair = (rows: { key: string | null; c: number }[]) =>
    rows.filter((r) => r.key).map((r) => ({ key: String(r.key), value: Number(r.c) }));

  return jsonResponse(200, {
    ok: true,
    counts: { users, bookings, quotes, vehicles, pending_bookings: pendingBookings, new_quotes: newQuotes },
    breakdowns: {
      bookings_by_service: toPair(bookingsByServiceRows),
      bookings_by_status:  toPair(bookingsByStatusRows),
      quotes_by_service:   toPair(quotesByServiceRows),
      quotes_by_status:    toPair(quotesByStatusRows),
      users_by_role:       toPair(usersByRoleRows),
    },
    recent: {
      bookings: recentBookings.map((b) => ({
        id: b.bookingId || String(b.id), name: b.name, email: b.email, service: b.service,
        status: b.status, created_at: new Date(b.createdAt).toISOString(),
      })),
      quotes: recentQuotes.map((q) => ({
        id: q.quoteId || String(q.id), name: q.name, email: q.email, service: q.service,
        status: q.status, created_at: new Date(q.createdAt).toISOString(),
      })),
      users: recentUsers.map((u) => ({
        id: String(u.id), name: u.name, email: u.email, role: u.role,
        created_at: new Date(u.createdAt).toISOString(),
      })),
    },
  });
};

export const handler = wrapHandler(inner);

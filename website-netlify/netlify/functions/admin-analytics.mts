/**
 * Admin: analytics aggregates for the /admin/analytics page.
 *
 *   GET /api/admin/analytics
 *   → {
 *       ok,
 *       revenue: { total_kobo, today_kobo, week_kobo, month_kobo },
 *       revenue_by_day: [{ day, revenue_kobo, jobs }],        // last 30 days
 *       bookings_by_day: [{ day, count }],                    // last 30 days
 *       users_by_week: [{ week, count }],                     // last 12 weeks
 *       service_usage: [{ key, value }],                      // bookings by service
 *       jobs_by_status: [{ key, value }],
 *       top_pros: [{ mechanic_id, name, email, rating, lifetime_kobo, completed_jobs }],
 *     }
 *
 * Revenue = sum of jobs.price_paid_kobo on completed jobs.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const [revRows, revByDay, bookingsByDay, usersByWeek, serviceUsage, jobsByStatus, topWallets, completedByMech] =
    await Promise.all([
      // Revenue rollups in one pass (filter clauses).
      db.select({
        total: sql<string>`coalesce(sum(${schema.jobs.pricePaidKobo}), 0)`,
        today: sql<string>`coalesce(sum(${schema.jobs.pricePaidKobo}) filter (where ${schema.jobs.completedAt} >= date_trunc('day', now())), 0)`,
        week: sql<string>`coalesce(sum(${schema.jobs.pricePaidKobo}) filter (where ${schema.jobs.completedAt} >= now() - interval '7 days'), 0)`,
        month: sql<string>`coalesce(sum(${schema.jobs.pricePaidKobo}) filter (where ${schema.jobs.completedAt} >= now() - interval '30 days'), 0)`,
      }).from(schema.jobs).where(eq(schema.jobs.status, "completed")),

      db.select({
        day: sql<string>`to_char(${schema.jobs.completedAt}, 'YYYY-MM-DD')`,
        revenue: sql<string>`coalesce(sum(${schema.jobs.pricePaidKobo}), 0)`,
        jobs: sql<number>`count(*)::int`,
      }).from(schema.jobs)
        .where(sql`${schema.jobs.status} = 'completed' and ${schema.jobs.completedAt} >= now() - interval '30 days'`)
        .groupBy(sql`1`).orderBy(sql`1`),

      db.select({
        day: sql<string>`to_char(${schema.bookings.createdAt}, 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      }).from(schema.bookings)
        .where(sql`${schema.bookings.createdAt} >= now() - interval '30 days'`)
        .groupBy(sql`1`).orderBy(sql`1`),

      db.select({
        week: sql<string>`to_char(date_trunc('week', ${schema.users.createdAt}), 'YYYY-MM-DD')`,
        count: sql<number>`count(*)::int`,
      }).from(schema.users)
        .where(sql`${schema.users.createdAt} >= now() - interval '12 weeks'`)
        .groupBy(sql`1`).orderBy(sql`1`),

      db.select({ key: schema.bookings.service, c: sql<number>`count(*)::int` })
        .from(schema.bookings).groupBy(schema.bookings.service)
        .orderBy(sql`count(*) desc`).limit(8),

      db.select({ key: schema.jobs.status, c: sql<number>`count(*)::int` })
        .from(schema.jobs).groupBy(schema.jobs.status),

      db.select({
        mechanic_id: schema.professionalWallets.mechanicId,
        lifetime_kobo: schema.professionalWallets.lifetimeKobo,
        name: schema.users.name,
        email: schema.users.email,
        rating: schema.mechanics.rating,
      })
        .from(schema.professionalWallets)
        .leftJoin(schema.mechanics, eq(schema.mechanics.id, schema.professionalWallets.mechanicId))
        .leftJoin(schema.users, eq(schema.users.id, schema.mechanics.userId))
        .orderBy(desc(schema.professionalWallets.lifetimeKobo))
        .limit(10),

      db.select({ mechanic_id: schema.jobs.mechanicId, c: sql<number>`count(*)::int` })
        .from(schema.jobs).where(eq(schema.jobs.status, "completed"))
        .groupBy(schema.jobs.mechanicId),
    ]);

  const completedMap = new Map<number, number>(
    completedByMech.map((r: { mechanic_id: number; c: number }) => [Number(r.mechanic_id), Number(r.c)]),
  );
  const rev = revRows[0] || { total: "0", today: "0", week: "0", month: "0" };

  return jsonResponse(200, {
    ok: true,
    revenue: {
      total_kobo: Number(rev.total),
      today_kobo: Number(rev.today),
      week_kobo: Number(rev.week),
      month_kobo: Number(rev.month),
    },
    revenue_by_day: revByDay.map((r: any) => ({ day: r.day, revenue_kobo: Number(r.revenue), jobs: Number(r.jobs) })),
    bookings_by_day: bookingsByDay.map((r: any) => ({ day: r.day, count: Number(r.count) })),
    users_by_week: usersByWeek.map((r: any) => ({ week: r.week, count: Number(r.count) })),
    service_usage: serviceUsage.filter((r: any) => r.key).map((r: any) => ({ key: String(r.key), value: Number(r.c) })),
    jobs_by_status: jobsByStatus.filter((r: any) => r.key).map((r: any) => ({ key: String(r.key), value: Number(r.c) })),
    top_pros: topWallets.map((w: any) => ({
      mechanic_id: Number(w.mechanic_id),
      name: w.name || "",
      email: w.email || "",
      rating: w.rating == null ? null : Number(w.rating),
      lifetime_kobo: Number(w.lifetime_kobo),
      completed_jobs: completedMap.get(Number(w.mechanic_id)) || 0,
    })),
  });
};

export const handler = wrapHandler(inner);

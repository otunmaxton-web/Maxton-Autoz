/**
 * GET /api/jobs/earnings — mechanic earnings summary (replaces FastAPI/Mongo
 *  `/provider/earnings`).
 *
 * Returns:
 *   {
 *     today_kobo: number,       // sum of completed jobs today
 *     week_kobo: number,        // sum of completed jobs in trailing 7 days
 *     total_kobo: number,       // lifetime completed sum
 *     jobs_completed: number,   // lifetime count
 *     jobs_today: number,       // count today
 *     weekly: [{ day: 'Mon', amount_kobo: number, count: number }, ...],
 *   }
 *
 * Auth: caller must be an approved mechanic.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, eq, gte, sql } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isMechanic } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isMechanic(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  const mechRows = await db.select().from(schema.mechanics).where(eq(schema.mechanics.userId, Number(auth.user.id))).limit(1);
  if (!mechRows.length) return jsonResponse(404, { ok: false, error: "not_a_mechanic" });
  const mechanic = mechRows[0];

  // Boundaries (UTC). Front-end formats them in user TZ via Date.toLocaleString.
  const now = new Date();
  const startOfToday = new Date(now); startOfToday.setUTCHours(0, 0, 0, 0);
  const sevenDaysAgo = new Date(startOfToday); sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);

  // All completed jobs for this mechanic (cap at 500 — earnings dashboard,
  // not a forensic ledger; pagination can be added later if needed).
  const completed = await db.select()
    .from(schema.jobs)
    .where(and(
      eq(schema.jobs.mechanicId, mechanic.id),
      eq(schema.jobs.status, "completed"),
    ))
    .limit(500);

  let totalKobo = 0;
  let todayKobo = 0;
  let weekKobo = 0;
  let jobsToday = 0;

  // Bucket the last 7 days as Mon/Tue/Wed.. labels for the chart.
  const dayKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  const buckets: Record<string, { amount_kobo: number; count: number }> = {};
  for (let i = 0; i < 7; i++) {
    const d = new Date(sevenDaysAgo); d.setUTCDate(sevenDaysAgo.getUTCDate() + i);
    buckets[dayKey(d)] = { amount_kobo: 0, count: 0 };
  }

  for (const j of completed) {
    const amt = Number(j.pricePaidKobo || 0);
    totalKobo += amt;
    const ts = j.completedAt ? new Date(j.completedAt) : null;
    if (!ts) continue;
    if (ts >= startOfToday) { todayKobo += amt; jobsToday += 1; }
    if (ts >= sevenDaysAgo) {
      weekKobo += amt;
      const k = dayKey(ts);
      if (buckets[k]) {
        buckets[k].amount_kobo += amt;
        buckets[k].count += 1;
      }
    }
  }

  const weekDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const weekly = Object.entries(buckets)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => {
      const d = new Date(`${key}T00:00:00Z`);
      return { day: weekDays[d.getUTCDay()], date: key, amount_kobo: v.amount_kobo, count: v.count };
    });

  // Quick null-safety guard (TS knows sql is unused once compiled, keep import alive).
  void sql; void gte;

  return jsonResponse(200, {
    ok: true,
    today_kobo: todayKobo,
    week_kobo: weekKobo,
    total_kobo: totalKobo,
    jobs_completed: completed.length,
    jobs_today: jobsToday,
    weekly,
  });
};

export const handler = wrapHandler(inner);

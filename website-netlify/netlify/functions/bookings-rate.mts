/**
 * POST /api/bookings/:id/rate
 *
 * Customer rates the pro after job completion.
 * Body: { stars: 1..5, review?: string }
 *
 * Rules:
 *   - Booking must be status=completed
 *   - Caller must be the booking owner (authenticated userId match OR email match)
 *   - One rating per (jobId, customerUserId) — idempotent, second call updates
 *   - Updates mechanics.rating (running average) as a side effect
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq, sql } from "drizzle-orm";
import {
  db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

function pathId(event: HandlerEvent): string | null {
  const q = (event.queryStringParameters || {}).id;
  if (q) return q;
  const m = (event.path || "").match(/\/bookings\/([^/]+)\/rate/);
  return m ? m[1] : null;
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;

  const idStr = pathId(event);
  if (!idStr) return jsonResponse(400, { ok: false, error: "missing_booking_id" });
  const numericId = Number(idStr);
  const clause = Number.isFinite(numericId)
    ? eq(schema.bookings.id, numericId)
    : eq(schema.bookings.bookingId, idStr);

  const [b] = await db.select().from(schema.bookings).where(clause).limit(1);
  if (!b) return jsonResponse(404, { ok: false, error: "not_found" });
  if (b.status !== "completed") return jsonResponse(400, { ok: false, error: "booking_not_completed" });

  const authedUserId = String(auth.user.id);
  if (String(b.userId || "") !== authedUserId) {
    return jsonResponse(403, { ok: false, error: "forbidden" });
  }

  const body = event.body ? JSON.parse(event.body) : {};
  const stars = Math.max(1, Math.min(5, Number(body.stars)));
  if (!Number.isFinite(stars)) return jsonResponse(400, { ok: false, error: "invalid_stars" });
  const review = String(body.review || "").trim().slice(0, 1000);

  const [job] = await db.select().from(schema.jobs).where(eq(schema.jobs.bookingId, b.id)).limit(1);
  if (!job) return jsonResponse(404, { ok: false, error: "no_job_for_booking" });

  // Upsert: delete existing rating from this customer for this job first.
  await db
    .delete(schema.professionalRatings)
    .where(sql`${schema.professionalRatings.jobId} = ${job.id} AND ${schema.professionalRatings.customerUserId} = ${Number(authedUserId)}`);
  await db.insert(schema.professionalRatings).values({
    mechanicId: job.mechanicId, jobId: job.id, customerUserId: Number(authedUserId), stars, review,
  });

  // Recompute avg rating for this mechanic and cache on mechanics.rating.
  const [avgRow] = await db
    .select({ avg: sql<number>`cast(coalesce(avg(stars), 0) as float)`.as("avg") })
    .from(schema.professionalRatings)
    .where(eq(schema.professionalRatings.mechanicId, job.mechanicId));
  await db
    .update(schema.mechanics)
    .set({ rating: String((avgRow?.avg || 0).toFixed(2)), updatedAt: new Date() })
    .where(eq(schema.mechanics.id, job.mechanicId));

  return jsonResponse(200, { ok: true, stars, mechanic_avg: Number(avgRow?.avg || 0) });
};

export const handler = wrapHandler(inner);

/**
 * POST /api/jobs/action
 *
 * Body: { job_id: number, action: "accept"|"decline"|"start"|"complete", reason?: string, price_paid_kobo?: number }
 *
 * Auth: caller must be the mechanic assigned to the job. State machine:
 *   offered  -> accept  => accepted
 *   offered  -> decline => declined
 *   accepted -> start   => started   (en_route + started collapsed for v1)
 *   started  -> complete => completed
 *
 * Any other transition returns 409 conflict. Idempotent: re-running the same
 * action on the same terminal state returns 200 with no_change=true.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, eq } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  parseBody,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isMechanic } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

type Action = "accept" | "decline" | "start" | "complete";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isMechanic(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  const body = parseBody<{ job_id?: unknown; action?: unknown; reason?: unknown; price_paid_kobo?: unknown }>(event) || {};
  const jobId = Number(body.job_id);
  if (!Number.isInteger(jobId) || jobId <= 0) return jsonResponse(400, { ok: false, error: "invalid_job_id" });
  const action = String(body.action || "") as Action;
  if (!["accept", "decline", "start", "complete"].includes(action)) {
    return jsonResponse(400, { ok: false, error: "invalid_action" });
  }

  const mechRows = await db.select().from(schema.mechanics).where(eq(schema.mechanics.userId, Number(auth.user.id))).limit(1);
  if (!mechRows.length) return jsonResponse(404, { ok: false, error: "not_a_mechanic" });
  const mechanic = mechRows[0];
  if (mechanic.status !== "approved") return jsonResponse(403, { ok: false, error: "mechanic_not_approved" });

  const jobRows = await db.select().from(schema.jobs)
    .where(and(eq(schema.jobs.id, jobId), eq(schema.jobs.mechanicId, mechanic.id))).limit(1);
  if (!jobRows.length) return jsonResponse(404, { ok: false, error: "job_not_found" });
  const job = jobRows[0];

  const now = new Date();
  const update: Partial<typeof schema.jobs.$inferInsert> = {};

  // State machine guards.
  if (action === "accept") {
    if (job.status === "accepted") return jsonResponse(200, { ok: true, no_change: true, job: serializeJob(job) });
    if (job.status !== "offered") return jsonResponse(409, { ok: false, error: "invalid_transition", from: job.status, action });
    update.status = "accepted"; update.acceptedAt = now;
  } else if (action === "decline") {
    if (job.status === "declined") return jsonResponse(200, { ok: true, no_change: true, job: serializeJob(job) });
    if (job.status !== "offered") return jsonResponse(409, { ok: false, error: "invalid_transition", from: job.status, action });
    update.status = "declined"; update.cancelledAt = now;
    update.cancelReason = typeof body.reason === "string" ? body.reason.slice(0, 240) : "declined_by_mechanic";
  } else if (action === "start") {
    if (job.status === "started") return jsonResponse(200, { ok: true, no_change: true, job: serializeJob(job) });
    if (job.status !== "accepted") return jsonResponse(409, { ok: false, error: "invalid_transition", from: job.status, action });
    update.status = "started"; update.startedAt = now;
  } else if (action === "complete") {
    if (job.status === "completed") return jsonResponse(200, { ok: true, no_change: true, job: serializeJob(job) });
    if (job.status !== "started") return jsonResponse(409, { ok: false, error: "invalid_transition", from: job.status, action });
    update.status = "completed"; update.completedAt = now;
    if (typeof body.price_paid_kobo === "number" && Number.isFinite(body.price_paid_kobo) && body.price_paid_kobo >= 0) {
      update.pricePaidKobo = Math.floor(body.price_paid_kobo);
    }
  }

  const updated = await db.update(schema.jobs).set(update).where(eq(schema.jobs.id, jobId)).returning();
  log.info("job-action", { event, mechanic: String(mechanic.id), job_id: String(jobId), action, from: job.status, to: update.status });

  return jsonResponse(200, { ok: true, job: serializeJob(updated[0]) });
};

function serializeJob(j: typeof schema.jobs.$inferSelect) {
  return {
    id: String(j.id),
    booking_id: String(j.bookingId),
    mechanic_id: String(j.mechanicId),
    status: j.status,
    offered_at: j.offeredAt ? new Date(j.offeredAt).toISOString() : null,
    accepted_at: j.acceptedAt ? new Date(j.acceptedAt).toISOString() : null,
    started_at: j.startedAt ? new Date(j.startedAt).toISOString() : null,
    completed_at: j.completedAt ? new Date(j.completedAt).toISOString() : null,
    cancelled_at: j.cancelledAt ? new Date(j.cancelledAt).toISOString() : null,
    cancel_reason: j.cancelReason ?? null,
    price_paid_kobo: j.pricePaidKobo ?? null,
    notes: j.notes || "",
  };
}

export const handler = wrapHandler(inner);

/**
 * Consolidated professional ("I'm A Pro") API.
 *
 * Routes handled here (all under /api/pro/*):
 *
 *   GET    /api/pro/me                     → profile + wallet + kyc + stats
 *   POST   /api/pro/onboarding             → upsert step 1-6 profile fields
 *   POST   /api/pro/documents              → upload a doc (base64)
 *   POST   /api/pro/availability           → { online: bool, lat?, lng? }
 *   GET    /api/pro/jobs?status=           → assigned/offered jobs feed
 *   POST   /api/pro/jobs/:id/action        → { action: accept|decline|en_route|arrived|start|complete }
 *   GET    /api/pro/earnings?period=today|week|month|lifetime
 *   GET    /api/pro/wallet                 → balance + last 20 txns
 *
 * Handler dispatches on `event.path` after the /.netlify/functions/pro prefix
 * (Netlify Rewrites strip the /api prefix so /api/pro/x becomes /pro/x by the
 * time the handler runs). See netlify.toml for the wildcard rewrite.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { requirePro, requireOnlinePro, getOrCreatePro, payoutKobo, platformFeeKobo } from "./lib/pro";

function pathOf(event: HandlerEvent): string {
  // Path arrives as either /api/pro/foo (rewrite) or /.netlify/functions/pro/foo (direct).
  let p = event.path || "";
  p = p.replace(/^\/api\/pro\/?/, "/");
  p = p.replace(/^\/.netlify\/functions\/pro\/?/, "/");
  if (!p.startsWith("/")) p = "/" + p;
  return p;
}

function jobActionAllowed(current: string, action: string): string | null {
  const legal: Record<string, string[]> = {
    offered: ["accept", "decline"],
    accepted: ["en_route", "cancel"],
    en_route: ["arrived", "cancel"],
    arrived: ["start", "cancel"],
    started: ["complete", "cancel"],
  };
  const next: Record<string, string> = {
    accept: "accepted",
    decline: "declined",
    en_route: "en_route",
    arrived: "arrived",
    start: "started",
    complete: "completed",
    cancel: "cancelled",
  };
  if (!legal[current] || !legal[current].includes(action)) return null;
  return next[action] || null;
}

async function meHandler(event: HandlerEvent) {
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const uid = Number(auth.user.id);
  const pro = await getOrCreatePro(uid);

  const [mechRow] = await db.select().from(schema.mechanics).where(eq(schema.mechanics.id, pro.mechanicId)).limit(1);
  const [wallet] = await db.select().from(schema.professionalWallets).where(eq(schema.professionalWallets.mechanicId, pro.mechanicId)).limit(1);
  const [profile] = await db.select().from(schema.professionalProfiles).where(eq(schema.professionalProfiles.mechanicId, pro.mechanicId)).limit(1);
  const docs = await db.select().from(schema.professionalDocuments).where(eq(schema.professionalDocuments.mechanicId, pro.mechanicId));

  // Aggregate stats
  const jobCounts = await db
    .select({ status: schema.jobs.status, count: sql<number>`cast(count(*) as int)`.as("count") })
    .from(schema.jobs)
    .where(eq(schema.jobs.mechanicId, pro.mechanicId))
    .groupBy(schema.jobs.status);
  const stats: Record<string, number> = {};
  for (const r of jobCounts) stats[r.status] = r.count;

  // Average rating
  const ratingAgg = await db
    .select({
      avg: sql<number>`cast(coalesce(avg(stars),0) as float)`.as("avg"),
      count: sql<number>`cast(count(*) as int)`.as("count"),
    })
    .from(schema.professionalRatings)
    .where(eq(schema.professionalRatings.mechanicId, pro.mechanicId));

  return jsonResponse(200, {
    ok: true,
    pro: {
      mechanic_id: pro.mechanicId,
      user_id: uid,
      name: (auth.user as any).name || "",
      email: auth.user.email,
      phone: (auth.user as any).phone || "",
      status: mechRow?.status || "pending",
      online: mechRow?.online || false,
      lat: mechRow?.lat ?? null,
      lng: mechRow?.lng ?? null,
      specialties: mechRow?.specialties || [],
      last_seen_at: mechRow?.lastSeenAt || null,
    },
    profile: profile || null,
    wallet: wallet || null,
    documents: docs,
    stats: {
      jobs_completed: stats.completed || 0,
      jobs_offered: stats.offered || 0,
      jobs_accepted: stats.accepted || 0,
      jobs_declined: stats.declined || 0,
      jobs_cancelled: stats.cancelled || 0,
      avg_rating: Number(ratingAgg[0]?.avg || 0),
      rating_count: ratingAgg[0]?.count || 0,
      acceptance_rate:
        (stats.offered || 0) + (stats.accepted || 0) + (stats.declined || 0) === 0
          ? 0
          : (stats.accepted || 0) /
            ((stats.offered || 0) + (stats.accepted || 0) + (stats.declined || 0)),
    },
  });
}

async function onboardingHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;
  const body = event.body ? JSON.parse(event.body) : {};

  // Whitelist fields that can be updated via onboarding.
  const update: any = { updatedAt: new Date() };
  const fields: (keyof typeof update)[] = [
    "address", "city", "state", "category",
    "bankName", "accountNumber", "accountName",
    "emergencyContactName", "emergencyContactPhone",
  ];
  const cameFrom: Record<string, string> = {
    bank_name: "bankName", account_number: "accountNumber", account_name: "accountName",
    emergency_contact_name: "emergencyContactName", emergency_contact_phone: "emergencyContactPhone",
  };
  for (const k of Object.keys(body)) {
    const target = cameFrom[k] || k;
    if (fields.includes(target as any) && typeof body[k] === "string") {
      update[target] = String(body[k]).trim().slice(0, 400);
    }
  }
  if (Number.isFinite(body.onboarding_step)) {
    update.onboardingStep = Math.max(0, Math.min(6, Number(body.onboarding_step)));
  }
  // Specialties (jsonb array) lives on mechanics table.
  if (Array.isArray(body.specialties)) {
    await db.update(schema.mechanics).set({ specialties: body.specialties.slice(0, 8), updatedAt: new Date() }).where(eq(schema.mechanics.id, p.mechanicId));
  }

  await db.update(schema.professionalProfiles).set(update).where(eq(schema.professionalProfiles.mechanicId, p.mechanicId));

  return jsonResponse(200, { ok: true });
}

async function uploadDocHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;

  const body = event.body ? JSON.parse(event.body) : {};
  const docType = String(body.doc_type || "").trim();
  const dataUrl = String(body.data_url || "").trim();
  const allowedTypes = ["nin", "drivers_license", "proof_of_address", "passport_photo", "professional_id"];
  if (!allowedTypes.includes(docType)) return jsonResponse(400, { ok: false, error: "invalid_doc_type" });
  if (!dataUrl.startsWith("data:") || dataUrl.length > 3_500_000) {
    return jsonResponse(400, { ok: false, error: "invalid_data_url_or_too_large" });
  }

  // Delete previous doc of same type (only latest submission per type is kept).
  await db
    .delete(schema.professionalDocuments)
    .where(and(eq(schema.professionalDocuments.mechanicId, p.mechanicId), eq(schema.professionalDocuments.docType, docType)));

  const [row] = await db
    .insert(schema.professionalDocuments)
    .values({ mechanicId: p.mechanicId, docType, dataUrl, status: "pending" })
    .returning({ id: schema.professionalDocuments.id });

  return jsonResponse(200, { ok: true, document_id: row.id });
}

async function availabilityHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;
  if (p.status !== "approved") {
    return jsonResponse(403, { ok: false, error: "not_approved", status: p.status });
  }
  const body = event.body ? JSON.parse(event.body) : {};
  const online = !!body.online;
  const patch: any = { online, lastSeenAt: new Date(), updatedAt: new Date() };
  if (Number.isFinite(body.lat)) patch.lat = String(body.lat);
  if (Number.isFinite(body.lng)) patch.lng = String(body.lng);
  await db.update(schema.mechanics).set(patch).where(eq(schema.mechanics.id, p.mechanicId));
  return jsonResponse(200, { ok: true, online });
}

async function jobsFeedHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;
  const params = event.queryStringParameters || {};
  const status = String(params.status || "").trim();

  const clauses: any[] = [eq(schema.jobs.mechanicId, p.mechanicId)];
  if (status) clauses.push(eq(schema.jobs.status, status));

  const jobs = await db
    .select({
      job_id: schema.jobs.id,
      booking_id: schema.jobs.bookingId,
      status: schema.jobs.status,
      offered_at: schema.jobs.offeredAt,
      accepted_at: schema.jobs.acceptedAt,
      started_at: schema.jobs.startedAt,
      completed_at: schema.jobs.completedAt,
      price_paid_kobo: schema.jobs.pricePaidKobo,
      notes: schema.jobs.notes,
      // Booking context (denormalized for the pro feed)
      customer_name: schema.bookings.name,
      customer_phone: schema.bookings.phone,
      service: schema.bookings.service,
      vehicle_make: schema.bookings.vehicleMake,
      vehicle_model: schema.bookings.vehicleModel,
      vehicle_year: schema.bookings.vehicleYear,
      lat: schema.bookings.lat,
      lng: schema.bookings.lng,
      address: schema.bookings.address,
      location: schema.bookings.location,
      booking_notes: schema.bookings.notes,
      price_kobo: schema.bookings.priceKobo,
    })
    .from(schema.jobs)
    .leftJoin(schema.bookings, eq(schema.bookings.id, schema.jobs.bookingId))
    .where(and(...clauses))
    .orderBy(desc(schema.jobs.offeredAt))
    .limit(50);

  // Attach expected payout (post-fee) for each job.
  const enriched = jobs.map((j) => ({
    ...j,
    expected_payout_kobo: payoutKobo(Number(j.price_kobo || j.price_paid_kobo || 0)),
    platform_fee_kobo: platformFeeKobo(Number(j.price_kobo || j.price_paid_kobo || 0)),
  }));

  return jsonResponse(200, { ok: true, jobs: enriched });
}

async function jobActionHandler(event: HandlerEvent, jobIdStr: string) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;
  const jobId = Number(jobIdStr);
  if (!Number.isFinite(jobId)) return jsonResponse(400, { ok: false, error: "invalid_job_id" });

  const body = event.body ? JSON.parse(event.body) : {};
  const action = String(body.action || "").trim();

  const [job] = await db.select().from(schema.jobs).where(and(eq(schema.jobs.id, jobId), eq(schema.jobs.mechanicId, p.mechanicId))).limit(1);
  if (!job) return jsonResponse(404, { ok: false, error: "job_not_found" });

  const nextStatus = jobActionAllowed(job.status, action);
  if (!nextStatus) return jsonResponse(400, { ok: false, error: "invalid_transition", from: job.status, action });

  const now = new Date();
  const patch: any = { status: nextStatus };
  if (action === "accept") patch.acceptedAt = now;
  else if (action === "en_route") patch.startedAt = patch.startedAt ?? job.startedAt ?? null; // no dedicated col
  else if (action === "start") patch.startedAt = now;
  else if (action === "complete") patch.completedAt = now;
  else if (action === "cancel") { patch.cancelledAt = now; patch.cancelReason = String(body.reason || "").slice(0, 200); }

  await db.update(schema.jobs).set(patch).where(eq(schema.jobs.id, jobId));

  // Also update linked booking's status for the customer's view.
  const bookingStatusMap: Record<string, string> = {
    accepted: "confirmed", en_route: "in_progress", arrived: "in_progress",
    started: "in_progress", completed: "completed", cancelled: "cancelled",
  };
  if (bookingStatusMap[nextStatus]) {
    await db.update(schema.bookings).set({ status: bookingStatusMap[nextStatus], updatedAt: now }).where(eq(schema.bookings.id, job.bookingId));
  }

  // Wallet + ledger on completion — credit the pro's available balance now.
  if (nextStatus === "completed") {
    const [b] = await db.select({ priceKobo: schema.bookings.priceKobo }).from(schema.bookings).where(eq(schema.bookings.id, job.bookingId)).limit(1);
    const price = Number(b?.priceKobo || job.pricePaidKobo || 0);
    const payout = payoutKobo(price);
    const fee = platformFeeKobo(price);
    if (payout > 0) {
      await db.insert(schema.professionalTransactions).values({
        mechanicId: p.mechanicId,
        jobId,
        type: "payout",
        amountKobo: payout,
        description: `Job #${jobId} payout (${(fee / 100).toFixed(2)} NGN platform fee)`,
      });
      await db
        .update(schema.professionalWallets)
        .set({
          availableKobo: sql`${schema.professionalWallets.availableKobo} + ${payout}`,
          lifetimeKobo: sql`${schema.professionalWallets.lifetimeKobo} + ${payout}`,
          updatedAt: now,
        })
        .where(eq(schema.professionalWallets.mechanicId, p.mechanicId));
    }
  }

  return jsonResponse(200, { ok: true, status: nextStatus });
}

async function earningsHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;
  const period = String(event.queryStringParameters?.period || "today");

  const now = new Date();
  const startMap: Record<string, Date> = {
    today: new Date(now.getFullYear(), now.getMonth(), now.getDate()),
    week: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6),
    month: new Date(now.getFullYear(), now.getMonth(), 1),
  };
  const start = startMap[period] || null;

  const clauses: any[] = [eq(schema.professionalTransactions.mechanicId, p.mechanicId), eq(schema.professionalTransactions.type, "payout")];
  if (start) clauses.push(gte(schema.professionalTransactions.createdAt, start));

  const rows = await db.select().from(schema.professionalTransactions).where(and(...clauses)).orderBy(desc(schema.professionalTransactions.createdAt)).limit(500);
  const total = rows.reduce((acc, r) => acc + Number(r.amountKobo), 0);

  // Simple daily buckets for the chart (last 7 days).
  const daily: Record<string, number> = {};
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    daily[key] = 0;
  }
  for (const r of rows) {
    const key = new Date(r.createdAt as any).toISOString().slice(0, 10);
    if (key in daily) daily[key] += Number(r.amountKobo);
  }

  return jsonResponse(200, {
    ok: true,
    period,
    total_kobo: total,
    txns: rows.slice(0, 50),
    daily,
  });
}

async function walletHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;
  const [wallet] = await db.select().from(schema.professionalWallets).where(eq(schema.professionalWallets.mechanicId, p.mechanicId)).limit(1);
  const txns = await db
    .select()
    .from(schema.professionalTransactions)
    .where(eq(schema.professionalTransactions.mechanicId, p.mechanicId))
    .orderBy(desc(schema.professionalTransactions.createdAt))
    .limit(20);
  return jsonResponse(200, { ok: true, wallet, txns });
}

async function withdrawalsHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;

  if (event.httpMethod === "GET") {
    const rows = await db
      .select()
      .from(schema.professionalWithdrawals)
      .where(eq(schema.professionalWithdrawals.mechanicId, p.mechanicId))
      .orderBy(desc(schema.professionalWithdrawals.createdAt))
      .limit(50);
    return jsonResponse(200, { ok: true, withdrawals: rows });
  }

  // POST — file a cashout request.
  const body = event.body ? JSON.parse(event.body) : {};
  const amountKobo = Math.floor(Number(body.amount_kobo) || 0);
  if (!Number.isFinite(amountKobo) || amountKobo < 200000) {
    // Minimum ₦2,000 cashout (200,000 kobo).
    return jsonResponse(400, { ok: false, error: "min_amount_2000" });
  }

  // Feature fee: flat 1% platform fee on withdrawals, minimum ₦50.
  const feeKobo = Math.max(5000, Math.ceil(amountKobo * 0.01));
  const totalDebit = amountKobo + feeKobo;

  // Load wallet + profile bank details.
  const [wallet] = await db.select().from(schema.professionalWallets).where(eq(schema.professionalWallets.mechanicId, p.mechanicId)).limit(1);
  const [profile] = await db.select().from(schema.professionalProfiles).where(eq(schema.professionalProfiles.mechanicId, p.mechanicId)).limit(1);
  if (!wallet || Number(wallet.availableKobo) < totalDebit) {
    return jsonResponse(400, { ok: false, error: "insufficient_balance", need_kobo: totalDebit, available_kobo: Number(wallet?.availableKobo || 0) });
  }
  if (!profile?.accountNumber || !profile?.bankName) {
    return jsonResponse(400, { ok: false, error: "bank_details_missing", hint: "Add your bank details in step 5 of onboarding." });
  }

  // Debit available balance immediately (funds move to "in-flight"). Reversed
  // on rejection by the admin flow.
  await db
    .update(schema.professionalWallets)
    .set({
      availableKobo: sql`${schema.professionalWallets.availableKobo} - ${totalDebit}`,
      updatedAt: new Date(),
    })
    .where(eq(schema.professionalWallets.mechanicId, p.mechanicId));

  const [row] = await db
    .insert(schema.professionalWithdrawals)
    .values({
      mechanicId: p.mechanicId,
      amountKobo, feeKobo,
      method: "bank_transfer",
      bankName: profile.bankName,
      accountNumber: profile.accountNumber,
      accountName: profile.accountName,
      status: "pending",
    })
    .returning({ id: schema.professionalWithdrawals.id });

  await db.insert(schema.professionalTransactions).values({
    mechanicId: p.mechanicId, type: "withdrawal", amountKobo: -totalDebit,
    description: `Cashout request WD-${row.id} (fee: ₦${(feeKobo/100).toFixed(2)})`,
  });

  return jsonResponse(200, { ok: true, withdrawal_id: row.id, fee_kobo: feeKobo, amount_kobo: amountKobo });
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const p = pathOf(event);
  const m = event.httpMethod;

  if (p === "/me" && m === "GET") return meHandler(event);
  if (p === "/onboarding" && m === "POST") return onboardingHandler(event);
  if (p === "/documents" && m === "POST") return uploadDocHandler(event);
  if (p === "/availability" && m === "POST") return availabilityHandler(event);
  if (p === "/jobs" && m === "GET") return jobsFeedHandler(event);
  if (p === "/earnings" && m === "GET") return earningsHandler(event);
  if (p === "/wallet" && m === "GET") return walletHandler(event);
  if (p === "/withdrawals" && (m === "GET" || m === "POST")) return withdrawalsHandler(event);

  // /jobs/:id/action
  const jm = p.match(/^\/jobs\/(\d+)\/action$/);
  if (jm && m === "POST") return jobActionHandler(event, jm[1]);

  return methodNotAllowed();
};

export const handler = wrapHandler(inner);

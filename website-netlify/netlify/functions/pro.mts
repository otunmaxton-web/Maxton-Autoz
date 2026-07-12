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
import { logAdminAction } from "./lib/admin-audit";

/* ─── Dispatch engine configuration (admin-tunable via site_settings) ─── */

type DispatchConfig = {
  windowSec: number; baseKm: number; incrKm: number; maxKm: number;
  weights: { distance: number; rating: number; acceptance: number; completion: number; activity: number };
};

const DISPATCH_DEFAULTS: DispatchConfig = {
  windowSec: 60, baseKm: 10, incrKm: 10, maxKm: 50,
  weights: { distance: 40, rating: 20, acceptance: 15, completion: 15, activity: 10 },
};

async function dispatchConfig(): Promise<DispatchConfig> {
  try {
    const rows = await db.select().from(schema.siteSettings);
    const m = new Map<string, string>(rows.map((r: { key: string; value: string }) => [r.key, r.value]));
    const num = (k: string, d: number) => { const v = Number(m.get(k)); return Number.isFinite(v) && v > 0 ? v : d; };
    return {
      windowSec: num("dispatch_window_seconds", 60),
      baseKm: num("dispatch_base_radius_km", 10),
      incrKm: num("dispatch_radius_increment_km", 10),
      maxKm: num("dispatch_max_radius_km", 50),
      weights: {
        distance: num("weight_distance", 40),
        rating: num("weight_rating", 20),
        acceptance: num("weight_acceptance", 15),
        completion: num("weight_completion", 15),
        activity: num("weight_activity", 10),
      },
    };
  } catch {
    return DISPATCH_DEFAULTS; // site_settings table not deployed yet
  }
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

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
  // Accept both `data_url` (web) and `image_base64` (mobile verification screen).
  const dataUrl = String(body.data_url || body.image_base64 || "").trim();
  const docNumber = String(body.doc_number || "").trim().slice(0, 80) || null;
  const expiresAt = /^\d{4}-\d{2}-\d{2}$/.test(String(body.expires_at || "")) ? String(body.expires_at) : null;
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
    .values({ mechanicId: p.mechanicId, docType, dataUrl, docNumber, expiresAt, status: "pending" })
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

/**
 * GET /api/pro/jobs/available — Uber-style broadcast pool.
 *
 * A booking is "Open" while status='pending' and no active job exists.
 * Broadcast rounds: every `dispatch_window_seconds` the search radius grows
 * by `dispatch_radius_increment_km` (capped at `dispatch_max_radius_km`), so
 * unclaimed jobs are automatically rebroadcast to a wider pool. Offers carry
 * `expires_in_seconds` (countdown to the next rebroadcast) + `radius_km`.
 *
 * Eligibility: when both sides have GPS coords, the pro must be inside the
 * current-round radius. Bookings without coords broadcast to everyone.
 */
async function availableJobsHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;

  if (p.status !== "approved") {
    return jsonResponse(200, { ok: true, offers: [], reason: "not_approved", status: p.status });
  }
  if (!p.online) {
    return jsonResponse(200, { ok: true, offers: [], reason: "offline" });
  }

  const cfg = await dispatchConfig();

  // Open bookings from the last 7 days (older unclaimed requests are stale).
  const rows = await db.execute(sql`
    SELECT b.id, b.booking_id, b.name, b.email, b.phone, b.service,
           b.vehicle_make, b.vehicle_model, b.vehicle_year,
           b.preferred_date, b.preferred_time, b.location, b.address,
           b.lat, b.lng, b.notes, b.price_kobo, b.booking_fields,
           b.created_at
    FROM bookings b
    WHERE b.status = 'pending'
      AND b.created_at > now() - interval '7 days'
      AND NOT EXISTS (
        SELECT 1 FROM jobs j
        WHERE j.booking_id = b.id
          AND j.status IN ('accepted', 'en_route', 'arrived', 'started', 'completed')
      )
      AND NOT EXISTS (
        SELECT 1 FROM jobs j2
        WHERE j2.booking_id = b.id
          AND j2.mechanic_id = ${p.mechanicId}
          AND j2.status IN ('declined', 'cancelled')
      )
    ORDER BY b.created_at DESC
    LIMIT 30
  `);
  const raw = (rows.rows || rows) as any[];

  const [mechRow] = await db.select({ lat: schema.mechanics.lat, lng: schema.mechanics.lng })
    .from(schema.mechanics)
    .where(eq(schema.mechanics.id, p.mechanicId))
    .limit(1);
  const proLat = mechRow?.lat != null ? Number(mechRow.lat) : null;
  const proLng = mechRow?.lng != null ? Number(mechRow.lng) : null;

  const nowMs = Date.now();
  const offers = raw
    .map((b) => {
      const bLat = b.lat != null ? Number(b.lat) : null;
      const bLng = b.lng != null ? Number(b.lng) : null;
      let distanceKm: number | null = null;
      if (bLat !== null && bLng !== null && proLat !== null && proLng !== null) {
        distanceKm = Number(haversineKm(proLat, proLng, bLat, bLng).toFixed(2));
      }

      // Broadcast round + expanding radius.
      const createdMs = b.created_at ? new Date(b.created_at).getTime() : nowMs;
      const elapsedSec = Math.max(0, (nowMs - createdMs) / 1000);
      const round = Math.floor(elapsedSec / cfg.windowSec);
      const radiusKm = Math.min(cfg.baseKm + round * cfg.incrKm, cfg.maxKm);
      const expiresIn = Math.max(1, Math.ceil(cfg.windowSec - (elapsedSec % cfg.windowSec)));

      // Outside the current-round radius → not eligible YET (will appear on a
      // later rebroadcast as the radius grows).
      if (distanceKm !== null && distanceKm > radiusKm) return null;

      const priceKobo = Number(b.price_kobo || 0);
      return {
        booking_id: b.id,
        booking_ref: b.booking_id,
        customer_name: b.name,
        customer_phone: b.phone,
        service: b.service,
        vehicle: `${b.vehicle_make || ""} ${b.vehicle_model || ""} ${b.vehicle_year || ""}`.trim(),
        location: b.location,
        address: b.address,
        lat: bLat, lng: bLng,
        notes: b.notes,
        preferred_date: b.preferred_date,
        preferred_time: b.preferred_time,
        booking_fields: b.booking_fields || {},
        price_kobo: priceKobo || null,
        expected_payout_kobo: priceKobo ? payoutKobo(priceKobo) : null,
        platform_fee_kobo: priceKobo ? platformFeeKobo(priceKobo) : null,
        distance_km: distanceKm,
        round,
        radius_km: radiusKm,
        window_seconds: cfg.windowSec,
        expires_in_seconds: expiresIn,
        created_at: b.created_at ? new Date(b.created_at).toISOString() : null,
      };
    })
    .filter(Boolean) as any[];

  // Nearest first; unknown distances last, newest first among those.
  offers.sort((a, b) => {
    if (a.distance_km === null && b.distance_km === null) return (b.created_at || "").localeCompare(a.created_at || "");
    if (a.distance_km === null) return 1;
    if (b.distance_km === null) return -1;
    return a.distance_km - b.distance_km;
  });

  return jsonResponse(200, {
    ok: true,
    offers,
    window_seconds: cfg.windowSec,
    pro: { online: p.online, status: p.status },
  });
}

/**
 * POST /api/pro/jobs/claim
 * Body: { booking_id: number }
 *
 * Race-safe assignment state machine (Open → Reserved → Assigned):
 *   1. SELECT ... FOR UPDATE locks the booking row — concurrent claimers
 *      queue behind the lock inside a single Postgres transaction.
 *   2. Status flips to 'reserved' (reservation stamp: reserved_at/reserved_by).
 *   3. Assignment verification re-checks no active job exists.
 *   4. Only then: job row created + booking flips to 'confirmed' (Assigned).
 * The losing claimer sees a non-pending status after the lock releases and
 * receives 409 already_claimed — duplicate assignments are impossible.
 *
 * The winning assignment decision (distance, priority score, round) is
 * written to the admin audit log for dispatch forensics.
 */
async function claimJobHandler(event: HandlerEvent) {
  const p = await requirePro(event);
  if ("error" in p) return p.error;
  if (p.status !== "approved") return jsonResponse(403, { ok: false, error: "not_approved" });
  if (!p.online) return jsonResponse(409, { ok: false, error: "offline" });

  const body = event.body ? JSON.parse(event.body) : {};
  const bookingId = Number(body.booking_id);
  if (!Number.isInteger(bookingId) || bookingId <= 0) {
    return jsonResponse(400, { ok: false, error: "invalid_booking_id" });
  }

  // Pro identity + coords (outside the transaction — read-only).
  const [proRow] = await db
    .select({
      name: schema.users.name,
      lat: schema.mechanics.lat,
      lng: schema.mechanics.lng,
      rating: schema.mechanics.rating,
      lastSeenAt: schema.mechanics.lastSeenAt,
    })
    .from(schema.mechanics)
    .leftJoin(schema.users, eq(schema.users.id, schema.mechanics.userId))
    .where(eq(schema.mechanics.id, p.mechanicId))
    .limit(1);

  const now = new Date();
  let outcome: { err?: number; code?: string; status?: string; jobId?: number; bLat?: number | null; bLng?: number | null } = {};

  await db.transaction(async (tx: any) => {
    // ── Open? Lock the booking row. ──
    const locked = await tx.execute(sql`
      SELECT id, status, provider_id, lat, lng FROM bookings WHERE id = ${bookingId} FOR UPDATE
    `);
    const b = ((locked.rows || locked) as any[])[0];
    if (!b) { outcome = { err: 404, code: "booking_not_found" }; return; }
    if (b.status !== "pending" || b.provider_id) {
      outcome = { err: 409, code: "already_claimed", status: b.status };
      return;
    }

    // ── Reserved ──
    await tx.execute(sql`
      UPDATE bookings SET status = 'reserved', reserved_at = now(), reserved_by = ${p.mechanicId}, updated_at = now()
      WHERE id = ${bookingId}
    `);

    // ── Assignment verification: no active job may exist. ──
    const existing = await tx.execute(sql`
      SELECT 1 FROM jobs
      WHERE booking_id = ${bookingId}
        AND status IN ('accepted', 'en_route', 'arrived', 'started', 'completed')
      LIMIT 1
    `);
    if (((existing.rows || existing) as any[]).length) {
      outcome = { err: 409, code: "already_claimed" };
      throw new Error("rollback_already_claimed"); // roll the reservation back
    }

    // ── Assigned ──
    const ins = await tx.execute(sql`
      INSERT INTO jobs (booking_id, mechanic_id, status, offered_at, accepted_at)
      VALUES (${bookingId}, ${p.mechanicId}, 'accepted', now(), now())
      RETURNING id
    `);
    const jobId = Number(((ins.rows || ins) as any[])[0].id);
    await tx.execute(sql`
      UPDATE bookings SET status = 'confirmed', provider_id = ${p.mechanicId},
             provider_name = ${proRow?.name || null}, updated_at = now()
      WHERE id = ${bookingId}
    `);
    outcome = {
      jobId,
      bLat: b.lat != null ? Number(b.lat) : null,
      bLng: b.lng != null ? Number(b.lng) : null,
    };
  }).catch((e: any) => {
    if (String(e?.message || "") !== "rollback_already_claimed") throw e;
  });

  if (outcome.err) {
    return jsonResponse(outcome.err, { ok: false, error: outcome.code, ...(outcome.status ? { status: outcome.status } : {}) });
  }

  // ── Priority-score audit trail (best-effort; never blocks the claim). ──
  try {
    const cfg = await dispatchConfig();
    const proLat = proRow?.lat != null ? Number(proRow.lat) : null;
    const proLng = proRow?.lng != null ? Number(proRow.lng) : null;
    let distanceKm: number | null = null;
    if (proLat !== null && proLng !== null && outcome.bLat != null && outcome.bLng != null) {
      distanceKm = Number(haversineKm(proLat, proLng, outcome.bLat, outcome.bLng).toFixed(2));
    }
    const counts = await db
      .select({ status: schema.jobs.status, c: sql<number>`count(*)::int` })
      .from(schema.jobs).where(eq(schema.jobs.mechanicId, p.mechanicId)).groupBy(schema.jobs.status);
    const st: Record<string, number> = {};
    for (const r of counts as any[]) st[r.status] = Number(r.c);
    const offered = (st.offered || 0) + (st.accepted || 0) + (st.declined || 0) + (st.completed || 0) + (st.cancelled || 0);
    const acceptRate = offered ? ((st.accepted || 0) + (st.completed || 0)) / offered : 1;
    const doneOrDropped = (st.completed || 0) + (st.cancelled || 0);
    const completeRate = doneOrDropped ? (st.completed || 0) / doneOrDropped : 1;
    const rating = Number(proRow?.rating || 0);
    const minsSinceSeen = proRow?.lastSeenAt ? (Date.now() - new Date(proRow.lastSeenAt as any).getTime()) / 60000 : 999;
    const activity = Math.max(0, 1 - minsSinceSeen / 60); // fades to 0 after 1h idle
    const w = cfg.weights;
    const distScore = distanceKm === null ? 0.5 : Math.max(0, 1 - Math.min(distanceKm, cfg.maxKm) / cfg.maxKm);
    const score = Number((
      w.distance * distScore + w.rating * (rating / 5) + w.acceptance * acceptRate +
      w.completion * completeRate + w.activity * activity
    ).toFixed(2));
    await logAdminAction(event, { id: p.userId, email: p.user.email }, "dispatch.assign", String(bookingId), {
      job_id: outcome.jobId, mechanic_id: p.mechanicId, distance_km: distanceKm, score,
      components: { distance: distScore, rating, acceptance: Number(acceptRate.toFixed(2)), completion: Number(completeRate.toFixed(2)), activity: Number(activity.toFixed(2)) },
    });
  } catch (e) {
    console.error("[pro/claim] score audit failed:", e);
  }

  return jsonResponse(200, {
    ok: true,
    job_id: outcome.jobId,
    booking_id: bookingId,
    status: "accepted",
    accepted_at: now.toISOString(),
  });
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

/* ═══════════════ Session B.1 — Schedule / Messages / Settings ═══════════════ */

/** GET  /api/pro/schedule   → 7 weekly rows { day_of_week, start_min, end_min, active }
 *  PUT  /api/pro/schedule   → body { schedule: [{day_of_week, start_min, end_min, active}] } (upsert all)
 */
async function scheduleHandler(event: HandlerEvent) {
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const uid = Number(auth.user.id);
  const pro = await getOrCreatePro(uid);

  if (event.httpMethod === "GET") {
    const rows = await db.select().from(schema.professionalSchedules)
      .where(eq(schema.professionalSchedules.mechanicId, pro.id));
    return jsonResponse(200, { ok: true, schedule: rows });
  }

  const body = JSON.parse(event.body || "{}");
  const items = Array.isArray(body.schedule) ? body.schedule : [];
  for (const it of items) {
    const dow = Number(it.day_of_week);
    if (!Number.isInteger(dow) || dow < 0 || dow > 6) continue;
    const startMin = Math.max(0, Math.min(1440, Number(it.start_min ?? 480)));
    const endMin = Math.max(startMin, Math.min(1440, Number(it.end_min ?? 1080)));
    const active = Boolean(it.active ?? true);
    // upsert
    await db.execute(sql`
      INSERT INTO professional_schedules (mechanic_id, day_of_week, start_min, end_min, active, updated_at)
      VALUES (${pro.id}, ${dow}, ${startMin}, ${endMin}, ${active}, now())
      ON CONFLICT (mechanic_id, day_of_week) DO UPDATE
        SET start_min = EXCLUDED.start_min,
            end_min   = EXCLUDED.end_min,
            active    = EXCLUDED.active,
            updated_at = now()
    `);
  }
  const rows = await db.select().from(schema.professionalSchedules)
    .where(eq(schema.professionalSchedules.mechanicId, pro.id));
  return jsonResponse(200, { ok: true, schedule: rows });
}

/** GET   /api/pro/blocked-dates            → list of blocked date rows
 *  POST  /api/pro/blocked-dates  body { blocked_date, reason? }
 *  DELETE /api/pro/blocked-dates?id=NN
 */
async function blockedDatesHandler(event: HandlerEvent) {
  const { userId } = requireAuth(event);
  const pro = await getOrCreatePro(userId);

  if (event.httpMethod === "GET") {
    const rows = await db.select().from(schema.professionalBlockedDates)
      .where(eq(schema.professionalBlockedDates.mechanicId, pro.id))
      .orderBy(desc(schema.professionalBlockedDates.blockedDate));
    return jsonResponse(200, { ok: true, blocked: rows });
  }

  if (event.httpMethod === "DELETE") {
    const id = Number(new URLSearchParams((event.rawQuery || "").split("?").pop() || "").get("id") || 0);
    if (!id) return jsonResponse(400, { ok: false, error: "id_required" });
    await db.delete(schema.professionalBlockedDates)
      .where(and(eq(schema.professionalBlockedDates.id, id), eq(schema.professionalBlockedDates.mechanicId, pro.id)));
    return jsonResponse(200, { ok: true });
  }

  // POST
  const body = JSON.parse(event.body || "{}");
  const blockedDate = String(body.blocked_date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(blockedDate)) return jsonResponse(400, { ok: false, error: "blocked_date_invalid" });
  const reason = String(body.reason || "").slice(0, 200);
  await db.execute(sql`
    INSERT INTO professional_blocked_dates (mechanic_id, blocked_date, reason)
    VALUES (${pro.id}, ${blockedDate}::date, ${reason})
    ON CONFLICT (mechanic_id, blocked_date) DO UPDATE SET reason = EXCLUDED.reason
  `);
  return jsonResponse(200, { ok: true });
}

/** GET   /api/pro/messages/threads         → { threads: [{other_user_id, other_name, last_body, last_at, unread}] }
 *
 *  Per the Role-Based Dashboard Restructure v2 spec, professionals can only
 *  chat with admins/dispatchers — customers have no direct messaging. We
 *  therefore filter the "other side" of every thread down to those roles
 *  before returning. Legacy customer↔pro rows still exist in the table
 *  (they were created before the spec change) but they are hidden from the
 *  Pro UI.
 */
async function messagesThreadsHandler(event: HandlerEvent) {
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = Number(auth.user.id);
  const rows = await db.execute(sql`
    WITH t AS (
      SELECT
        CASE WHEN from_user_id = ${userId} THEN to_user_id ELSE from_user_id END AS other_id,
        body,
        created_at,
        read_at,
        to_user_id
      FROM professional_messages
      WHERE from_user_id = ${userId} OR to_user_id = ${userId}
    ),
    latest AS (
      SELECT DISTINCT ON (other_id) other_id, body, created_at
      FROM t
      ORDER BY other_id, created_at DESC
    ),
    unread AS (
      SELECT other_id, COUNT(*)::int AS cnt
      FROM t
      WHERE to_user_id = ${userId} AND read_at IS NULL
      GROUP BY other_id
    )
    SELECT l.other_id AS other_user_id,
           u.name    AS other_name,
           u.email   AS other_email,
           l.body    AS last_body,
           l.created_at AS last_at,
           COALESCE(un.cnt, 0) AS unread
    FROM latest l
    LEFT JOIN users u ON u.id = l.other_id
    LEFT JOIN unread un ON un.other_id = l.other_id
    WHERE u.role IN ('admin', 'super_admin', 'dispatcher')
    ORDER BY l.created_at DESC
    LIMIT 50
  `);
  return jsonResponse(200, { ok: true, threads: rows.rows || rows });
}

/** GET  /api/pro/messages?other=NN[&booking=NN]   → chat history (paged newest last)
 *  POST /api/pro/messages   body { to_user_id, body, image_url?, booking_id? }
 */
async function messagesHandler(event: HandlerEvent) {
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = Number(auth.user.id);

  if (event.httpMethod === "GET") {
    const q = new URLSearchParams((event.rawQuery || "").split("?").pop() || "");
    const other = Number(q.get("other") || 0);
    if (!other) return jsonResponse(400, { ok: false, error: "other_required" });
    const rows = await db.execute(sql`
      SELECT id, booking_id, from_user_id, to_user_id, body, image_url, created_at, read_at
      FROM professional_messages
      WHERE (from_user_id = ${userId} AND to_user_id = ${other})
         OR (from_user_id = ${other}  AND to_user_id = ${userId})
      ORDER BY created_at ASC
      LIMIT 200
    `);
    // mark inbound as read
    await db.execute(sql`
      UPDATE professional_messages
         SET read_at = now()
       WHERE to_user_id = ${userId} AND from_user_id = ${other} AND read_at IS NULL
    `);
    return jsonResponse(200, { ok: true, messages: rows.rows || rows });
  }

  // POST — enforce Pro↔Admin only (per Role-Based Dashboard Restructure v2).
  // Direct chat with customer accounts is disabled; message must be to a
  // user whose role is admin/super_admin/dispatcher.
  const body = JSON.parse(event.body || "{}");
  const to = Number(body.to_user_id || 0);
  const text = String(body.body || "").slice(0, 2000);
  const imageUrl = body.image_url ? String(body.image_url).slice(0, 800) : null;
  const bookingId = body.booking_id ? Number(body.booking_id) : null;
  if (!to || (!text && !imageUrl)) return jsonResponse(400, { ok: false, error: "invalid_payload" });
  const [target] = await db.select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, to)).limit(1);
  if (!target || !["admin", "super_admin", "dispatcher"].includes(target.role)) {
    return jsonResponse(403, { ok: false, error: "messaging_restricted_to_admin" });
  }
  const [row] = await db.insert(schema.professionalMessages).values({
    fromUserId: userId,
    toUserId: to,
    body: text,
    imageUrl: imageUrl || undefined,
    bookingId: bookingId || undefined,
  }).returning();
  return jsonResponse(200, { ok: true, message: row });
}

/** GET  /api/pro/settings   → { profile, wallet, notifications, specialties, auto_accept }
 *  PUT  /api/pro/settings   → body { bank_name?, account_number?, account_name?, specialties?, notify_new_jobs?, notify_messages?, notify_payouts?, auto_accept? }
 */
async function settingsHandler(event: HandlerEvent) {
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const uid = Number(auth.user.id);
  const pro = await getOrCreatePro(uid);

  if (event.httpMethod === "GET") {
    const [profile] = await db.select().from(schema.professionalProfiles)
      .where(eq(schema.professionalProfiles.mechanicId, pro.id))
      .limit(1);
    return jsonResponse(200, {
      ok: true,
      profile: profile || null,
      pro: { id: pro.id, status: pro.status, name: pro.name, email: pro.email, phone: pro.phone },
    });
  }

  // PUT
  const body = JSON.parse(event.body || "{}");
  const patch: Record<string, any> = { updatedAt: new Date() };
  if (typeof body.bank_name === "string") patch.bankName = body.bank_name.slice(0, 100);
  if (typeof body.account_number === "string") patch.accountNumber = body.account_number.replace(/\D/g, "").slice(0, 20);
  if (typeof body.account_name === "string") patch.accountName = body.account_name.slice(0, 120);
  if (Array.isArray(body.specialties)) patch.specialties = body.specialties.slice(0, 12);
  if (typeof body.notify_new_jobs === "boolean") patch.notifyNewJobs = body.notify_new_jobs;
  if (typeof body.notify_messages === "boolean") patch.notifyMessages = body.notify_messages;
  if (typeof body.notify_payouts === "boolean") patch.notifyPayouts = body.notify_payouts;
  if (typeof body.auto_accept === "boolean") patch.autoAccept = body.auto_accept;

  // Ensure a profile row exists (getOrCreatePro doesn't guarantee professional_profiles row)
  await db.execute(sql`
    INSERT INTO professional_profiles (mechanic_id) VALUES (${pro.id})
    ON CONFLICT (mechanic_id) DO NOTHING
  `);
  // Apply patch one column at a time using tagged sql (safe, simple, no raw builder needed)
  const map: Record<string, string> = {
    bankName: "bank_name",
    accountNumber: "account_number",
    accountName: "account_name",
    specialties: "specialties",
    notifyNewJobs: "notify_new_jobs",
    notifyMessages: "notify_messages",
    notifyPayouts: "notify_payouts",
    autoAccept: "auto_accept",
  };
  for (const [k, v] of Object.entries(patch)) {
    if (k === "updatedAt") continue;
    const col = map[k];
    if (!col) continue;
    const val = k === "specialties" ? JSON.stringify(v) : v;
    await db.execute(sql`UPDATE professional_profiles SET ${sql.raw(col)} = ${val}, updated_at = now() WHERE mechanic_id = ${pro.id}`);
  }
  const [profile] = await db.select().from(schema.professionalProfiles)
    .where(eq(schema.professionalProfiles.mechanicId, pro.id))
    .limit(1);
  return jsonResponse(200, { ok: true, profile });
}



const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const p = pathOf(event);
  const m = event.httpMethod;

  if (p === "/me" && m === "GET") return meHandler(event);
  if (p === "/onboarding" && m === "POST") return onboardingHandler(event);
  if (p === "/documents" && m === "POST") return uploadDocHandler(event);
  if (p === "/documents" && m === "GET") return listDocsHandler(event);
  if (p === "/availability" && m === "POST") return availabilityHandler(event);
  if (p === "/jobs" && m === "GET") return jobsFeedHandler(event);
  if (p === "/jobs/available" && m === "GET") return availableJobsHandler(event);
  if (p === "/jobs/claim" && m === "POST") return claimJobHandler(event);
  if (p === "/earnings" && m === "GET") return earningsHandler(event);
  if (p === "/wallet" && m === "GET") return walletHandler(event);
  if (p === "/withdrawals" && (m === "GET" || m === "POST")) return withdrawalsHandler(event);
  if (p === "/schedule" && (m === "GET" || m === "PUT")) return scheduleHandler(event);
  if (p === "/blocked-dates" && (m === "GET" || m === "POST" || m === "DELETE")) return blockedDatesHandler(event);
  if (p === "/messages" && (m === "GET" || m === "POST")) return messagesHandler(event);
  if (p === "/messages/threads" && m === "GET") return messagesThreadsHandler(event);
  if (p === "/settings" && (m === "GET" || m === "PUT")) return settingsHandler(event);

  // /jobs/:id/action
  const jm = p.match(/^\/jobs\/(\d+)\/action$/);
  if (jm && m === "POST") return jobActionHandler(event, jm[1]);

  return methodNotAllowed();
};

export const handler = wrapHandler(inner);

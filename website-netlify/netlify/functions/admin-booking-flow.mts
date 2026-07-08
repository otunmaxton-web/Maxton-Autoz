/**
 * Admin: single-booking dispatch flow visualization.
 *   GET /api/admin/bookings/:id/flow
 *
 * Returns a comprehensive view of one booking suitable for the admin's
 * "Full Flow" page:
 *   • Booking core (customer, service, vehicle, location lat/lng)
 *   • ALL job offers ever made against this booking (not just the latest)
 *   • The currently-assigned pro with location, phone, rating, docs summary
 *   • A pre-computed timeline (requested → offered → accepted → en_route →
 *     started → completed / cancelled) with ISO timestamps so the client
 *     just renders it.
 *
 * The client polls this endpoint every ~10s until real-time WebSockets land.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc, eq, sql } from "drizzle-orm";
import { CORS, db, schema, jsonResponse, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

type TimelineEvent = {
  key: string;
  label: string;
  at: string | null;       // ISO string (or null if not yet reached)
  done: boolean;
  actor?: string;          // display name of the actor associated with this step
  meta?: string;           // optional secondary text (e.g. "Mechanic accepted")
};

function idFromPath(event: HandlerEvent): number | null {
  // Netlify redirect: /api/admin/bookings/:id/flow  →  admin-booking-flow?id=:id
  const q = Number(event.queryStringParameters?.id || "");
  if (Number.isInteger(q) && q > 0) return q;
  // Fallback: parse the last path segment before "/flow"
  const parts = (event.path || "").split("/").filter(Boolean);
  const flowIdx = parts.lastIndexOf("flow");
  if (flowIdx > 0) {
    const n = Number(parts[flowIdx - 1]);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return null;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  if (event.httpMethod !== "GET") {
    return { statusCode: 405, headers: CORS, body: JSON.stringify({ ok: false, error: "method_not_allowed" }) };
  }

  const id = idFromPath(event);
  if (!id) return jsonResponse(400, { ok: false, error: "invalid_id" });

  // Booking row
  const [b] = await db.select().from(schema.bookings).where(eq(schema.bookings.id, id)).limit(1);
  if (!b) return jsonResponse(404, { ok: false, error: "not_found" });

  // All job offers for this booking (most recent first)
  const jobRows = await db
    .select()
    .from(schema.jobs)
    .where(eq(schema.jobs.bookingId, id))
    .orderBy(desc(schema.jobs.offeredAt))
    .limit(50);

  // Pull mechanic + user data for each job (small N so a single query is fine)
  const mechIds = Array.from(new Set(jobRows.map((j) => j.mechanicId)));
  const mechMap = new Map<number, { name: string; email: string; phone: string; lat: number | null; lng: number | null; rating: number | null; status: string; online: boolean; last_seen_at: string | null }>();
  if (mechIds.length) {
    const raw = await db.execute(sql`
      SELECT m.id AS mech_id, m.status, m.online, m.lat, m.lng, m.rating, m.last_seen_at,
             u.name, u.email, u.phone
      FROM mechanics m
      LEFT JOIN users u ON u.id = m.user_id
      WHERE m.id = ANY(${mechIds}::int[])
    `);
    const rows = (raw.rows || raw) as any[];
    for (const r of rows) {
      mechMap.set(Number(r.mech_id), {
        name: r.name || `mechanic-${r.mech_id}`,
        email: r.email || "",
        phone: r.phone || "",
        lat: r.lat !== null && r.lat !== undefined ? Number(r.lat) : null,
        lng: r.lng !== null && r.lng !== undefined ? Number(r.lng) : null,
        rating: r.rating !== null && r.rating !== undefined ? Number(r.rating) : null,
        status: String(r.status || ""),
        online: !!r.online,
        last_seen_at: r.last_seen_at ? new Date(r.last_seen_at).toISOString() : null,
      });
    }
  }

  // Pick the active job (accepted / en_route / started) or the most recent offered
  const activeJob =
    jobRows.find((j) => ["accepted", "en_route", "started"].includes(j.status)) ||
    jobRows.find((j) => j.status === "completed") ||
    jobRows[0] ||
    null;

  const assignedMech = activeJob ? mechMap.get(activeJob.mechanicId) : null;

  // Build the canonical 5-step timeline. Each step is "done" when it has an
  // ISO timestamp OR when a later step is already done (implies the earlier
  // step must have happened).
  const timeline: TimelineEvent[] = [
    {
      key: "requested",
      label: "Booking requested",
      at: b.createdAt ? new Date(b.createdAt).toISOString() : null,
      done: true,
      actor: b.name || b.email || "Customer",
      meta: b.service || "Service",
    },
    {
      key: "offered",
      label: "Offered to pro",
      at: activeJob?.offeredAt ? new Date(activeJob.offeredAt).toISOString() : null,
      done: !!activeJob,
      actor: assignedMech?.name || (activeJob ? `mechanic-${activeJob.mechanicId}` : undefined),
      meta: activeJob ? `Job offer #${activeJob.id}` : undefined,
    },
    {
      key: "accepted",
      label: "Accepted by pro",
      at: activeJob?.acceptedAt ? new Date(activeJob.acceptedAt).toISOString() : null,
      done: !!activeJob?.acceptedAt || ["en_route", "started", "completed"].includes(activeJob?.status || ""),
      actor: assignedMech?.name,
    },
    {
      key: "en_route",
      label: "En route",
      at: null, // We don't currently store an en_route_at column; infer by status
      done: ["en_route", "started", "completed"].includes(activeJob?.status || ""),
      actor: assignedMech?.name,
      meta: activeJob?.status === "en_route" ? "Pro is heading to pickup" : undefined,
    },
    {
      key: "started",
      label: "Service started",
      at: activeJob?.startedAt ? new Date(activeJob.startedAt).toISOString() : null,
      done: !!activeJob?.startedAt || activeJob?.status === "completed",
      actor: assignedMech?.name,
    },
    {
      key: "completed",
      label: activeJob?.status === "cancelled" ? "Cancelled" : "Completed",
      at: activeJob?.cancelledAt
        ? new Date(activeJob.cancelledAt).toISOString()
        : activeJob?.completedAt
          ? new Date(activeJob.completedAt).toISOString()
          : null,
      done: activeJob?.status === "completed" || activeJob?.status === "cancelled",
      actor: assignedMech?.name,
      meta: activeJob?.cancelReason || undefined,
    },
  ];

  const pickupLat = b.lat !== null && b.lat !== undefined ? Number(b.lat) : null;
  const pickupLng = b.lng !== null && b.lng !== undefined ? Number(b.lng) : null;
  const proLat = assignedMech?.lat ?? null;
  const proLng = assignedMech?.lng ?? null;

  let distanceKm: number | null = null;
  let etaMin: number | null = null;
  if (
    pickupLat !== null && pickupLng !== null &&
    proLat !== null && proLng !== null
  ) {
    distanceKm = Number(haversineKm({ lat: pickupLat, lng: pickupLng }, { lat: proLat, lng: proLng }).toFixed(2));
    // Rough ETA: assume 30 km/h city average → minutes = km / 30 * 60
    etaMin = Math.max(1, Math.round((distanceKm / 30) * 60));
  }

  const offerHistory = jobRows.map((j) => {
    const m = mechMap.get(j.mechanicId);
    return {
      job_id: j.id,
      mechanic_id: j.mechanicId,
      mechanic_name: m?.name || `mechanic-${j.mechanicId}`,
      status: j.status,
      offered_at: j.offeredAt ? new Date(j.offeredAt).toISOString() : null,
      accepted_at: j.acceptedAt ? new Date(j.acceptedAt).toISOString() : null,
      started_at: j.startedAt ? new Date(j.startedAt).toISOString() : null,
      completed_at: j.completedAt ? new Date(j.completedAt).toISOString() : null,
      cancelled_at: j.cancelledAt ? new Date(j.cancelledAt).toISOString() : null,
      cancel_reason: j.cancelReason || null,
    };
  });

  return jsonResponse(200, {
    ok: true,
    booking: {
      id: b.bookingId || String(b.id),
      _id: String(b.id),
      status: b.status || "pending",
      service: b.service,
      customer: {
        name: b.name || "",
        email: b.email || "",
        phone: b.phone || "",
        user_id: b.userId || null,
      },
      vehicle: {
        make: b.vehicleMake || "",
        model: b.vehicleModel || "",
        year: b.vehicleYear || "",
        display: `${b.vehicleMake || ""} ${b.vehicleModel || ""} ${b.vehicleYear || ""}`.trim(),
      },
      pickup: {
        lat: pickupLat,
        lng: pickupLng,
        address: b.address || "",
        location_text: b.location || "",
      },
      notes: b.notes || "",
      preferred_date: b.preferredDate || "",
      preferred_time: b.preferredTime || "",
      created_at: b.createdAt ? new Date(b.createdAt).toISOString() : null,
      updated_at: b.updatedAt ? new Date(b.updatedAt).toISOString() : null,
      booking_fields: b.bookingFields || {},
      source: b.source || "website",
    },
    assigned_pro: assignedMech
      ? {
          mechanic_id: activeJob!.mechanicId,
          name: assignedMech.name,
          email: assignedMech.email,
          phone: assignedMech.phone,
          rating: assignedMech.rating,
          online: assignedMech.online,
          status: assignedMech.status,
          lat: assignedMech.lat,
          lng: assignedMech.lng,
          last_seen_at: assignedMech.last_seen_at,
          current_job_status: activeJob!.status,
          current_job_id: activeJob!.id,
        }
      : null,
    dispatch: {
      distance_km: distanceKm,
      eta_min: etaMin,
      total_offers: offerHistory.length,
    },
    timeline,
    offer_history: offerHistory,
    server_time: new Date().toISOString(),
  });
};

export const handler = wrapHandler(inner);

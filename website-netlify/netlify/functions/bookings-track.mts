/**
 * GET /api/bookings/:id/track
 *
 * Public-ish tracker — the booking owner (or anonymous holder of the
 * booking_id + email combo, matching how the guest tracker works elsewhere)
 * can poll this every 10s while the job is active to see the pro's live
 * position + status.
 *
 * Response includes:
 *   - booking status (pending/confirmed/in_progress/completed/cancelled)
 *   - job status (offered/accepted/en_route/arrived/started/completed)
 *   - pro's name, phone, avg rating
 *   - pro's last GPS position + last_seen_at
 *   - naive haversine distance + linear ETA (≈30 km/h assumption)
 *
 * Deliberately simple — real routing via Google Directions comes with Maps key.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq } from "drizzle-orm";
import {
  db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2) ** 2 + Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) * Math.sin(dLng/2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

function pathId(event: HandlerEvent): string | null {
  // Rewrite maps /api/bookings/:id/track -> /.netlify/functions/bookings-track?id=... via TOML.
  // We accept both a route-splat-style path and ?id= query param.
  const q = (event.queryStringParameters || {}).id;
  if (q) return q;
  const m = (event.path || "").match(/\/bookings\/([^/]+)\/track/);
  return m ? m[1] : null;
}

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const bookingIdStr = pathId(event);
  if (!bookingIdStr) return jsonResponse(400, { ok: false, error: "missing_booking_id" });

  // Booking id can be either the public booking_id text or the numeric id.
  const numericId = Number(bookingIdStr);
  const clause = Number.isFinite(numericId)
    ? eq(schema.bookings.id, numericId)
    : eq(schema.bookings.bookingId, bookingIdStr);

  const [b] = await db.select().from(schema.bookings).where(clause).limit(1);
  if (!b) return jsonResponse(404, { ok: false, error: "not_found" });

  // Authorization: authenticated owner (userId matches) OR the same email as on
  // the booking (guest lookup mode).
  const auth = await requireAuth(event).catch(() => null);
  const authedUserId = auth && "user" in auth ? String(auth.user.id) : null;
  const emailGuess = ((event.queryStringParameters || {}).email || "").toLowerCase().trim();
  const ownerOk =
    (b.userId && authedUserId && String(b.userId) === authedUserId) ||
    (emailGuess && (b.email || "").toLowerCase() === emailGuess);
  if (!ownerOk) return jsonResponse(403, { ok: false, error: "forbidden" });

  // Load the latest assigned job (if any).
  const [job] = await db
    .select()
    .from(schema.jobs)
    .where(eq(schema.jobs.bookingId, b.id))
    .orderBy(desc(schema.jobs.offeredAt))
    .limit(1);

  let pro: any = null;
  let distanceKm: number | null = null;
  let etaMinutes: number | null = null;

  if (job) {
    const [m] = await db.select().from(schema.mechanics).where(eq(schema.mechanics.id, job.mechanicId)).limit(1);
    if (m) {
      const [u] = await db.select({ name: schema.users.name, phone: schema.users.phone }).from(schema.users).where(eq(schema.users.id, m.userId)).limit(1);
      pro = {
        name: u?.name || "Your Maxton Pro",
        phone: u?.phone || "",
        rating: Number(m.rating || 0),
        online: m.online,
        lat: m.lat ? Number(m.lat) : null,
        lng: m.lng ? Number(m.lng) : null,
        last_seen_at: m.lastSeenAt,
      };
      // Distance + ETA (very naive; assume 30 km/h city speed).
      if (b.lat && b.lng && m.lat && m.lng) {
        distanceKm = haversineKm(Number(m.lat), Number(m.lng), Number(b.lat), Number(b.lng));
        etaMinutes = Math.max(1, Math.round((distanceKm / 30) * 60));
      }
    }
  }

  return jsonResponse(200, {
    ok: true,
    booking: {
      id: b.id,
      booking_id: b.bookingId,
      status: b.status,
      service: b.service,
      lat: b.lat ? Number(b.lat) : null,
      lng: b.lng ? Number(b.lng) : null,
      address: b.address || b.location,
      created_at: b.createdAt,
      cancelled_at: b.cancelledAt || null,
      cancellation_reason: b.cancellationReason || "",
      cancellation_fee_kobo: b.cancellationFeeKobo != null ? Number(b.cancellationFeeKobo) : null,
    },
    job: job
      ? {
          id: job.id, status: job.status,
          offered_at: job.offeredAt, accepted_at: job.acceptedAt,
          started_at: job.startedAt, completed_at: job.completedAt,
          cancelled_at: job.cancelledAt || null,
        }
      : null,
    pro,
    distance_km: distanceKm != null ? Number(distanceKm.toFixed(2)) : null,
    eta_minutes: etaMinutes,
  });
};

export const handler = wrapHandler(inner);

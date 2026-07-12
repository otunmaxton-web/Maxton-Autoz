/**
 * GET /api/bookings/mine -- auth-gated list of bookings owned by current user.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = String(auth.user.id);

  // Match by user_id (modern bookings) OR by email for guest bookings the user can claim.
  const rows = await db.select().from(schema.bookings)
    .where(or(
      eq(schema.bookings.userId, userId),
      and(eq(schema.bookings.email, auth.user.email), isNull(schema.bookings.userId)),
    ))
    .orderBy(desc(schema.bookings.createdAt))
    .limit(100);

  const bookings = rows.map((d) => ({
    id: d.bookingId || String(d.id),
    numeric_id: d.id,
    service: d.service,
    vehicle: `${d.vehicleMake || ""} ${d.vehicleModel || ""} ${d.vehicleYear || ""}`.trim(),
    preferred_date: d.preferredDate,
    preferred_time: d.preferredTime,
    location: d.location,
    notes: d.notes,
    status: d.status || "pending",
    created_at: new Date(d.createdAt).toISOString(),
    is_owned: d.userId === userId,
    price_kobo: d.priceKobo != null ? Number(d.priceKobo) : null,
    provider_name: d.providerName || null,
    payment_method: d.paymentMethod || "",
    cancelled_at: d.cancelledAt ? new Date(d.cancelledAt).toISOString() : null,
    cancellation_reason: d.cancellationReason || "",
    cancellation_fee_kobo: d.cancellationFeeKobo != null ? Number(d.cancellationFeeKobo) : null,
  }));

  return jsonResponse(200, { ok: true, bookings });
};

export const handler = wrapHandler(inner);

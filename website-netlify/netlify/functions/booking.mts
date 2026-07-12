/**
 * Netlify serverless function: POST /api/booking
 * Receives service-booking requests from the /book page.
 *
 * Persists to the Netlify Database (bookings table) and, if SendGrid is
 * configured, emails a notification.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { randomBytes } from "node:crypto";
import { db, schema, getBearerOrCookieToken, verifyAccessToken } from "./lib/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};
const json = (s: number, b: Record<string, unknown>) => ({
  statusCode: s,
  headers: { "Content-Type": "application/json", ...CORS },
  body: JSON.stringify(b),
});

async function persist(doc: typeof schema.bookings.$inferInsert): Promise<true | "past" | false> {
  try {
    await db.insert(schema.bookings).values(doc);
    return true;
  } catch (err: any) {
    if (String(err?.message || "").includes("booking_in_past")) return "past";
    console.error("[booking] db insert failed:", err);
    return false;
  }
}

async function notifyEmail(doc: Record<string, unknown>): Promise<boolean> {
  const apiKey = process.env.SENDGRID_API_KEY;
  const sender = process.env.SENDGRID_FROM_EMAIL;
  if (!apiKey || !sender) return false;
  const to = process.env.CONTACT_TO_EMAIL || "hello@maxtonautoz.com";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        personalizations: [{ to: [{ email: to }] }],
        from: { email: sender, name: "Maxton Bookings" },
        reply_to: { email: doc.email as string, name: doc.name as string },
        subject: `[Booking] ${doc.service} for ${doc.name}`,
        content: [{
          type: "text/plain",
          value:
            `Booking ID: ${doc.booking_id}\n` +
            `Service   : ${doc.service}\n` +
            `Name      : ${doc.name}\n` +
            `Email     : ${doc.email}\n` +
            `Phone     : ${doc.phone}\n` +
            `Vehicle   : ${doc.vehicle_make} ${doc.vehicle_model} (${doc.vehicle_year})\n` +
            `Preferred : ${doc.preferred_date} ${doc.preferred_time}\n` +
            `Location  : ${doc.location}\n` +
            `Notes     :\n${doc.notes || "-"}\n`,
        }],
      }),
    });
    clearTimeout(t);
    return res.ok;
  } catch (err) {
    console.error("[booking] sendgrid failed:", err);
    return false;
  }
}

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod === "GET") return json(200, { ok: true, endpoint: "booking", method: "POST" });
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "method_not_allowed" });

  let p: any;
  try { p = event.body ? JSON.parse(event.body) : {}; } catch { return json(400, { ok: false, error: "invalid_json" }); }

  const name = String(p.name ?? "").trim();
  const email = String(p.email ?? "").trim().toLowerCase();
  const phone = String(p.phone ?? "").trim();
  const service = String(p.service ?? "").trim();
  const vehicle_make = String(p.vehicle_make ?? "").trim();
  const vehicle_model = String(p.vehicle_model ?? "").trim();
  const vehicle_year = String(p.vehicle_year ?? "").trim();
  const preferred_date = String(p.preferred_date ?? "").trim();
  const preferred_time = String(p.preferred_time ?? "").trim();
  const location = String(p.location ?? "").trim();
  const notes = String(p.notes ?? "").trim();
  // Mobile dispatch extensions (all optional; website form omits them).
  const lat = Number(p.lat);
  const lng = Number(p.lng);
  const price_kobo = Math.max(0, Math.floor(Number(p.price_kobo) || 0));
  const payment_method = String(p.payment_method ?? "").trim().toLowerCase();
  const service_slug = String(p.service_slug ?? "").trim().toLowerCase();
  const category_slug = String(p.category_slug ?? "").trim().toLowerCase();
  // Phase 5 Booking Intelligence: optional service-specific extras object.
  // Tolerant parse — accept only flat string-valued maps, ignore anything else.
  let bookingFields: Record<string, string> = {};
  if (p.booking_fields && typeof p.booking_fields === "object" && !Array.isArray(p.booking_fields)) {
    for (const [k, v] of Object.entries(p.booking_fields as Record<string, unknown>)) {
      if (typeof k === "string" && k.length > 0 && k.length <= 60) {
        const sv = String(v ?? "").slice(0, 240);
        if (sv) bookingFields[k] = sv;
      }
    }
    // Cap to 20 fields to bound size.
    if (Object.keys(bookingFields).length > 20) {
      bookingFields = Object.fromEntries(Object.entries(bookingFields).slice(0, 20));
    }
  }

  if (!name || name.length > 120) return json(400, { ok: false, error: "invalid_name" });
  if (!email || !EMAIL_RE.test(email)) return json(400, { ok: false, error: "invalid_email" });
  if (!phone || phone.length > 40) return json(400, { ok: false, error: "invalid_phone" });
  if (!service) return json(400, { ok: false, error: "service_required" });
  if (!vehicle_make || !vehicle_model) return json(400, { ok: false, error: "invalid_vehicle" });
  if (!preferred_date) return json(400, { ok: false, error: "date_required" });
  if (!location || location.length > 240) return json(400, { ok: false, error: "invalid_location" });
  if (notes.length > 4000) return json(400, { ok: false, error: "notes_too_long" });

  // "Cash on completion" has been retired — only online methods are accepted.
  if (payment_method && !["card", "transfer"].includes(payment_method)) {
    return json(400, { ok: false, error: "invalid_payment_method", message: "Please choose card or bank transfer." });
  }

  // Coming-soon services can never reach checkout. Slugs are configurable via
  // admin settings (coming_soon_services); label matching is a safety net.
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  let comingSoon = ["car_rental_fleet", "maxton_premium"];
  try {
    const rows = await db.select().from(schema.siteSettings);
    const v = rows.find((r: { key: string; value: string }) => r.key === "coming_soon_services")?.value;
    if (v) comingSoon = v.split(",").map((s: string) => norm(s)).filter(Boolean);
  } catch { /* settings table may not exist yet — use defaults */ }
  const serviceNorm = norm(service);
  const blocked = comingSoon.some((slug) =>
    slug && (service_slug === slug || category_slug === slug || serviceNorm === slug || serviceNorm.includes(slug)),
  ) || serviceNorm.includes("rental_fleet") || serviceNorm.includes("maxton_premium");
  if (blocked) {
    return json(400, { ok: false, error: "service_coming_soon", message: "This service will be available in a future release." });
  }

  // Past date/time guard (Africa/Lagos = UTC+1, no DST). Also enforced by a
  // DB trigger for the date component.
  if (/^\d{4}-\d{2}-\d{2}$/.test(preferred_date)) {
    const nowLagos = new Date(Date.now() + 3_600_000); // UTC+1
    const todayStr = nowLagos.toISOString().slice(0, 10);
    const nowHHMM = nowLagos.toISOString().slice(11, 16);
    if (preferred_date < todayStr) {
      return json(400, { ok: false, error: "past_datetime", message: "Please select a future date and time." });
    }
    if (preferred_date === todayStr && /^\d{2}:\d{2}/.test(preferred_time) && preferred_time.slice(0, 5) < nowHHMM) {
      return json(400, { ok: false, error: "past_datetime", message: "Please select a future date and time." });
    }
  }

  // Best-effort attach user_id when a valid Bearer/cookie token is present (optional).
  let user_id: string | null = null;
  try {
    const tok = getBearerOrCookieToken(event);
    if (tok) {
      const pl = await verifyAccessToken(tok);
      if (pl?.sub) user_id = String(pl.sub);
    }
  } catch { /* unauthenticated bookings are allowed */ }

  const booking_id = `bk_${randomBytes(5).toString("hex")}`;
  const doc = {
    bookingId: booking_id,
    userId: user_id,
    name, email, phone, service,
    vehicleMake: vehicle_make, vehicleModel: vehicle_model, vehicleYear: vehicle_year,
    preferredDate: preferred_date, preferredTime: preferred_time, location, notes,
    bookingFields,
    ...(Number.isFinite(lat) && Number.isFinite(lng) ? { lat: String(lat), lng: String(lng), address: location } : {}),
    ...(price_kobo > 0 ? { priceKobo: price_kobo } : {}),
    paymentMethod: payment_method,
    ip: (event.headers["x-forwarded-for"] || "").split(",")[0].trim().slice(0, 64),
    userAgent: (event.headers["user-agent"] || "").slice(0, 240),
    status: "pending",
    source: p.source === "mobile" ? "mobile" : "website",
  };

  const emailDoc = {
    booking_id, name, email, phone, service,
    vehicle_make, vehicle_model, vehicle_year, preferred_date, preferred_time, location, notes,
  };
  const [stored, emailed] = await Promise.all([persist(doc), notifyEmail(emailDoc)]);
  console.log(
    `[booking] ${booking_id} ${name} <${email}> service=${service} ` +
    `vehicle=${vehicle_make}/${vehicle_model}/${vehicle_year} when=${preferred_date} ${preferred_time} ` +
    `loc=${location.slice(0, 80)} stored=${stored} emailed=${emailed}`,
  );
  if (stored === "past") return json(400, { ok: false, error: "past_datetime", message: "Please select a future date and time." });
  if (!stored) return json(503, { ok: false, error: "database_unavailable" });
  return json(200, { ok: true, id: booking_id, stored: true, emailed });
};

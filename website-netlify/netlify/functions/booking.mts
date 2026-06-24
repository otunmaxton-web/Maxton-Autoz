/**
 * Netlify serverless function: POST /api/booking
 * Receives service-booking requests from /book page.
 *
 * Persists to MongoDB collection 'bookings' if MONGODB_URI is configured.
 * Sends a notification email via SendGrid if SENDGRID_API_KEY + SENDGRID_FROM_EMAIL set.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { randomBytes } from "node:crypto";
import { getBearerOrCookieToken, verifyAccessToken } from "./lib/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
const json = (s: number, b: Record<string, unknown>) => ({
  statusCode: s,
  headers: { "Content-Type": "application/json", ...CORS },
  body: JSON.stringify(b),
});

async function persistMongo(doc: Record<string, unknown>): Promise<boolean> {
  const uri = process.env.MONGODB_URI;
  if (!uri) return false;
  try {
    const { MongoClient } = await import("mongodb");
    const dbName = process.env.MONGODB_DB || "maxton_autoz";
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 4000 });
    await client.connect();
    await client.db(dbName).collection("bookings").insertOne(doc);
    await client.close();
    return true;
  } catch (err) {
    console.error("[booking] mongo failed:", err);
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

  if (!name || name.length > 120) return json(400, { ok: false, error: "invalid_name" });
  if (!email || !EMAIL_RE.test(email)) return json(400, { ok: false, error: "invalid_email" });
  if (!phone || phone.length > 40) return json(400, { ok: false, error: "invalid_phone" });
  if (!service) return json(400, { ok: false, error: "service_required" });
  if (!vehicle_make || !vehicle_model) return json(400, { ok: false, error: "invalid_vehicle" });
  if (!preferred_date) return json(400, { ok: false, error: "date_required" });
  if (!location || location.length > 240) return json(400, { ok: false, error: "invalid_location" });
  if (notes.length > 4000) return json(400, { ok: false, error: "notes_too_long" });

  // Best-effort attach user_id when a valid Bearer/cookie token is present (optional).
  let user_id: string | undefined;
  try {
    const tok = getBearerOrCookieToken(event);
    if (tok) {
      const p = await verifyAccessToken(tok);
      if (p?.sub) user_id = String(p.sub);
    }
  } catch { /* unauthenticated bookings are allowed */ }

  const doc = {
    booking_id: `bk_${randomBytes(5).toString("hex")}`,
    ...(user_id ? { user_id } : {}),
    name, email, phone, service,
    vehicle_make, vehicle_model, vehicle_year,
    preferred_date, preferred_time, location, notes,
    ip: (event.headers["x-forwarded-for"] || "").split(",")[0].trim().slice(0, 64),
    user_agent: (event.headers["user-agent"] || "").slice(0, 240),
    created_at: new Date().toISOString(),
    status: "pending",
    source: "website",
  };

  const [stored, emailed] = await Promise.all([persistMongo(doc), notifyEmail(doc)]);
  console.log(
    `[booking] ${doc.booking_id} ${name} <${email}> service=${service} ` +
    `vehicle=${vehicle_make}/${vehicle_model}/${vehicle_year} when=${preferred_date} ${preferred_time} ` +
    `loc=${location.slice(0,80)} stored=${stored} emailed=${emailed}`,
  );
  return json(200, { ok: true, id: doc.booking_id, stored, emailed });
};

/**
 * Netlify serverless function: POST /api/quote
 * Receives quote requests from /quote page or service-detail CTA.
 * Persists to the Netlify Database (quote_requests table).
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
const json = (s: number, b: Record<string, unknown>) => ({ statusCode: s, headers: { "Content-Type": "application/json", ...CORS }, body: JSON.stringify(b) });

async function persist(doc: typeof schema.quoteRequests.$inferInsert): Promise<boolean> {
  try {
    await db.insert(schema.quoteRequests).values(doc);
    return true;
  } catch (err) {
    console.error("[quote] db insert failed:", err);
    return false;
  }
}

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "method_not_allowed" });
  let p: any;
  try { p = event.body ? JSON.parse(event.body) : {}; } catch { return json(400, { ok: false, error: "invalid_json" }); }

  const name = String(p.name ?? "").trim();
  const email = String(p.email ?? "").trim().toLowerCase();
  const phone = String(p.phone ?? "").trim();
  const service = String(p.service ?? "").trim();
  const vehicle = String(p.vehicle ?? "").trim();
  const description = String(p.description ?? "").trim();

  // Photos: array of data URLs (base64). Cap to 4 entries, each <= 4MB encoded.
  const rawPhotos = Array.isArray(p.photos) ? p.photos : [];
  const photos: string[] = [];
  for (const ph of rawPhotos.slice(0, 4)) {
    if (typeof ph === "string" && ph.startsWith("data:image/") && ph.length < 4_500_000) {
      photos.push(ph);
    }
  }

  if (!name || name.length > 120) return json(400, { ok: false, error: "invalid_name" });
  if (!email || !EMAIL_RE.test(email)) return json(400, { ok: false, error: "invalid_email" });
  if (!phone || phone.length > 40) return json(400, { ok: false, error: "invalid_phone" });
  if (!service) return json(400, { ok: false, error: "service_required" });
  if (description.length < 5 || description.length > 4000) return json(400, { ok: false, error: "invalid_description" });

  // Optional auth: attach user_id when a valid Bearer/cookie token is present.
  let user_id: string | null = null;
  try {
    const tok = getBearerOrCookieToken(event);
    if (tok) {
      const pl = await verifyAccessToken(tok);
      if (pl?.sub) user_id = String(pl.sub);
    }
  } catch { /* anonymous quote requests are allowed */ }

  const quote_id = `q_${randomBytes(5).toString("hex")}`;
  const doc = {
    quoteId: quote_id,
    userId: user_id,
    name, email, phone, service, vehicle, description,
    photos,
    photoCount: photos.length,
    ip: (event.headers["x-forwarded-for"] || "").split(",")[0].trim().slice(0, 64),
    userAgent: (event.headers["user-agent"] || "").slice(0, 240),
    status: "new",
    source: "website",
  };
  const stored = await persist(doc);
  console.log(`[quote] ${quote_id} ${name} <${email}> service=${service} vehicle=${vehicle} photos=${photos.length} stored=${stored} : ${description.slice(0, 160)}`);
  if (!stored) return json(503, { ok: false, error: "database_unavailable" });
  return json(200, { ok: true, id: quote_id, stored });
};

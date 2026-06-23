/**
 * Netlify serverless function: POST /api/contact (mapped via netlify.toml redirect)
 *
 * Mirrors the Vercel Python function:
 *   - Validates payload
 *   - Persists to MongoDB if MONGODB_URI set (collection: contact_messages)
 *   - Sends email via SendGrid if SENDGRID_API_KEY + SENDGRID_FROM_EMAIL set
 *   - Always logs to Netlify Function logs
 *   - Returns { ok, id, stored, emailed }
 *
 * Environment variables (Netlify -> Site settings -> Environment variables):
 *   MONGODB_URI           optional   mongodb:// or mongodb+srv:// URI
 *   MONGODB_DB            optional   default "maxton_autoz"
 *   SENDGRID_API_KEY      optional   SG.xxx
 *   SENDGRID_FROM_EMAIL   optional   verified sender, e.g. noreply@maxtonautoz.com
 *   CONTACT_TO_EMAIL      optional   inbox (default hello@maxtonautoz.com)
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { randomBytes } from "node:crypto";

const VALID_TOPICS = new Set(["general", "fleet", "press", "partner", "support"]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const json = (statusCode: number, body: Record<string, unknown>) => ({
  statusCode,
  headers: { "Content-Type": "application/json", ...CORS },
  body: JSON.stringify(body),
});

type Cleaned = {
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
};

function validate(payload: unknown): { ok: true; data: Cleaned } | { ok: false; error: string } {
  if (!payload || typeof payload !== "object") return { ok: false, error: "invalid_payload" };
  const p = payload as Record<string, unknown>;

  const name = String(p.name ?? "").trim();
  const email = String(p.email ?? "").trim().toLowerCase();
  const phone = String(p.phone ?? "").trim();
  let topic = String(p.topic ?? "general").trim();
  const message = String(p.message ?? "").trim();

  if (!name || name.length > 120) return { ok: false, error: "invalid_name" };
  if (!email || !EMAIL_RE.test(email) || email.length > 200) return { ok: false, error: "invalid_email" };
  if (phone.length > 40) return { ok: false, error: "invalid_phone" };
  if (!VALID_TOPICS.has(topic)) topic = "general";
  if (message.length < 5 || message.length > 4000) return { ok: false, error: "invalid_message" };

  return { ok: true, data: { name, email, phone, topic, message } };
}

async function persistMongo(doc: Record<string, unknown>): Promise<boolean> {
  const uri = process.env.MONGODB_URI;
  if (!uri) return false;
  try {
    // Lazy import so cold-start stays fast when no DB is configured.
    const { MongoClient } = await import("mongodb");
    const dbName = process.env.MONGODB_DB || "maxton_autoz";
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 4000 });
    await client.connect();
    await client.db(dbName).collection("contact_messages").insertOne(doc);
    await client.close();
    return true;
  } catch (err) {
    console.error("[contact] mongo insert failed:", err);
    return false;
  }
}

async function sendSendgrid(doc: Record<string, unknown> & Cleaned): Promise<boolean> {
  const apiKey = process.env.SENDGRID_API_KEY;
  const sender = process.env.SENDGRID_FROM_EMAIL;
  if (!apiKey || !sender) return false;
  const toAddr = process.env.CONTACT_TO_EMAIL || "hello@maxtonautoz.com";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        personalizations: [{ to: [{ email: toAddr }] }],
        from: { email: sender, name: "Maxton Website" },
        reply_to: { email: doc.email, name: doc.name },
        subject: `[Maxton site] ${doc.topic} from ${doc.name}`,
        content: [{
          type: "text/plain",
          value:
            `Name : ${doc.name}\nEmail: ${doc.email}\nPhone: ${doc.phone || "-"}\n` +
            `Topic: ${doc.topic}\n\n${doc.message}\n`,
        }],
      }),
    });
    clearTimeout(t);
    if (res.status >= 200 && res.status < 300) return true;
    console.error("[contact] sendgrid status", res.status, await res.text().catch(() => ""));
    return false;
  } catch (err) {
    console.error("[contact] sendgrid failed:", err);
    return false;
  }
}

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: CORS, body: "" };
  if (event.httpMethod === "GET") return json(200, { ok: true, endpoint: "contact", method: "POST" });
  if (event.httpMethod !== "POST") return json(405, { ok: false, error: "method_not_allowed" });

  let payload: unknown;
  try {
    payload = event.body ? JSON.parse(event.body) : {};
  } catch {
    return json(400, { ok: false, error: "invalid_json" });
  }

  const v = validate(payload);
  if (!v.ok) return json(400, { ok: false, error: v.error });

  const doc = {
    contact_id: `msg_${randomBytes(5).toString("hex")}`,
    ...v.data,
    ip: (event.headers["x-forwarded-for"] || "").split(",")[0].trim().slice(0, 64),
    user_agent: (event.headers["user-agent"] || "").slice(0, 240),
    created_at: new Date().toISOString(),
    status: "new",
    source: "website",
  };

  const [stored, emailed] = await Promise.all([persistMongo(doc), sendSendgrid(doc)]);
  console.log(
    `[contact] ${doc.topic} from ${doc.name} <${doc.email}> ` +
    `phone=${doc.phone || "-"} stored=${stored} emailed=${emailed} : ${doc.message.slice(0, 140)}`,
  );

  return json(200, { ok: true, id: doc.contact_id, stored, emailed });
};

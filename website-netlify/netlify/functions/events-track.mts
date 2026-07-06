/**
 * POST /api/events/track — mobile & web analytics ingestion.
 *
 * Fire-and-forget. Anonymous events allowed; if a Bearer token is present the
 * user_id column gets set for cohort analysis in the admin console. IP is
 * hashed (never stored raw) to keep GDPR/NDPR compliance simple.
 *
 * Body shape: { event_type: string, meta?: object }
 *
 * Replaces the legacy FastAPI endpoint of the same path — see
 * /app/memory/SESSION_B2A_REPORT.md for the migration context.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { createHash } from "node:crypto";
import { db, jsonResponse, methodNotAllowed, preflightOk, getBearerOrCookieToken, verifyAccessToken } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { sql } from "drizzle-orm";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = JSON.parse(event.body || "{}");
  const eventType = String(body.event_type || "").slice(0, 80).trim();
  if (!eventType) return jsonResponse(400, { ok: false, error: "event_type_required" });

  const meta = body.meta && typeof body.meta === "object" ? body.meta : {};
  const metaJson = JSON.stringify(meta).slice(0, 2000);

  // Optional caller identity — don't fail if no token or if token is invalid.
  let userId: number | null = null;
  try {
    const token = getBearerOrCookieToken(event);
    if (token) {
      const payload = await verifyAccessToken(token);
      const sub = Number(payload.sub);
      if (Number.isFinite(sub) && sub > 0) userId = sub;
    }
  } catch { /* anonymous */ }

  const rawIp = ((event.headers["x-nf-client-connection-ip"] || event.headers["x-forwarded-for"] || "") as string).split(",")[0].trim();
  const salt = process.env.ANALYTICS_IP_SALT || "maxton-analytics-v1";
  const ipHash = rawIp ? createHash("sha256").update(salt + rawIp).digest("hex").slice(0, 32) : null;
  const userAgent = (event.headers["user-agent"] || "").toString().slice(0, 200);

  try {
    await db.execute(sql`
      INSERT INTO analytics_events (user_id, event_type, meta, user_agent, ip_hash)
      VALUES (${userId}, ${eventType}, ${metaJson}::jsonb, ${userAgent}, ${ipHash})
    `);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn("[events-track] insert failed", err);
  }
  return jsonResponse(200, { ok: true });
};

export const handler = wrapHandler(inner);

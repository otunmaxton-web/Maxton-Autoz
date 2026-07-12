/**
 * Admin: site settings (key/value store, whitelisted keys).
 *
 *   GET  /api/admin/settings         → { ok, settings }  (defaults merged)
 *   POST /api/admin/settings         Body: { settings: { key: value, ... } }
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { db, schema, jsonResponse, methodNotAllowed, parseBody, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { logAdminAction } from "./lib/admin-audit";

/** Whitelisted keys with defaults. Anything else in the payload is ignored. */
const DEFAULTS: Record<string, string> = {
  site_name: "Maxton Autoz",
  support_email: "hello@maxtonautoz.com",
  support_phone: "",
  support_whatsapp: "",
  office_address: "",
  platform_fee_percent: "15",
  payouts_enabled: "true",
  bookings_enabled: "true",
  maintenance_mode: "false",
  maintenance_message: "",
};

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  if (event.httpMethod === "GET") {
    const rows = await db.select().from(schema.siteSettings);
    const settings = { ...DEFAULTS };
    for (const r of rows as (typeof schema.siteSettings.$inferSelect)[]) {
      if (r.key in DEFAULTS) settings[r.key] = r.value;
    }
    return jsonResponse(200, { ok: true, settings });
  }

  if (event.httpMethod !== "POST" && event.httpMethod !== "PUT") return methodNotAllowed();

  const body = parseBody<{ settings?: Record<string, unknown> }>(event) || {};
  const incoming = body.settings && typeof body.settings === "object" ? body.settings : {};
  const now = new Date();

  const changed: Record<string, string> = {};
  for (const [key, raw] of Object.entries(incoming)) {
    if (!(key in DEFAULTS)) continue;
    const value = String(raw ?? "").slice(0, 2000);
    changed[key] = value;
    await db.insert(schema.siteSettings)
      .values({ key, value, updatedAt: now })
      .onConflictDoUpdate({ target: schema.siteSettings.key, set: { value, updatedAt: now } });
  }

  if (Object.keys(changed).length === 0) return jsonResponse(400, { ok: false, error: "no_valid_settings" });

  await logAdminAction(event, { id: Number(auth.user.id), email: auth.user.email }, "settings.update", null, { keys: Object.keys(changed) });

  const rows = await db.select().from(schema.siteSettings);
  const settings = { ...DEFAULTS };
  for (const r of rows as (typeof schema.siteSettings.$inferSelect)[]) {
    if (r.key in DEFAULTS) settings[r.key] = r.value;
  }
  return jsonResponse(200, { ok: true, settings });
};

export const handler = wrapHandler(inner);

/**
 * POST /api/mechanics/register
 *
 * Auth-gated self-service: convert the current user into a pending mechanic.
 * - Sets users.role = 'mechanic'
 * - Inserts a mechanics row (status='pending', online=false)
 * - Idempotent: re-registering a pending/approved mechanic returns the
 *   existing row without changes.
 *
 * Admin still has to approve via POST /api/admin/mechanics?op=approve&id=...
 * before the user can receive job offers.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import {
  CORS,
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  parseBody,
  preflightOk,
  publicUser,
  requireAuth,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = Number(auth.user.id);

  // Optional onboarding payload -- specialties (list of slugs) and docs (key->url).
  const body = parseBody<{ specialties?: unknown; docs?: unknown }>(event) || {};
  const specialties = Array.isArray(body.specialties)
    ? body.specialties.filter((s): s is string => typeof s === "string" && s.length <= 40).slice(0, 12)
    : [];
  const docs: Record<string, string> = {};
  if (body.docs && typeof body.docs === "object" && !Array.isArray(body.docs)) {
    for (const [k, v] of Object.entries(body.docs as Record<string, unknown>)) {
      if (typeof v === "string" && v.length <= 1024 && k.length <= 32) docs[k] = v;
    }
  }

  // Idempotent check: if a mechanics row already exists, return it.
  const existingRows = await db.select().from(schema.mechanics).where(eq(schema.mechanics.userId, userId)).limit(1);
  if (existingRows.length) {
    return jsonResponse(200, {
      ok: true,
      already_registered: true,
      mechanic: serializeMechanic(existingRows[0]),
    });
  }

  // SECURITY: Never demote an admin to mechanic. Admins must remain admins;
  // if they want to accept jobs they should use a separate provider account.
  if (auth.user.role === "admin") {
    return jsonResponse(403, {
      ok: false,
      error: "admin_cannot_register_as_mechanic",
      message: "Admin accounts cannot self-register as a Service Pro. Use a separate email for provider testing.",
    });
  }

  // Flip role -> mechanic (idempotent for users who already had the role set).
  if (auth.user.role !== "mechanic") {
    await db.update(schema.users).set({ role: "mechanic" }).where(eq(schema.users.id, userId));
  }

  const inserted = await db.insert(schema.mechanics).values({
    userId,
    status: "pending",
    online: false,
    specialties,
    docs,
  }).returning();

  log.info("mechanic-registered", { event, user: String(userId) });
  return {
    statusCode: 201,
    headers: { "Content-Type": "application/json", ...CORS },
    body: JSON.stringify({
      ok: true,
      mechanic: serializeMechanic(inserted[0]),
      user: publicUser({ ...auth.user, role: "mechanic" }),
    }),
  };
};

function serializeMechanic(m: typeof schema.mechanics.$inferSelect) {
  return {
    id: String(m.id),
    user_id: String(m.userId),
    status: m.status,
    online: m.online,
    lat: m.lat ? Number(m.lat) : null,
    lng: m.lng ? Number(m.lng) : null,
    rating: m.rating ? Number(m.rating) : null,
    specialties: m.specialties || [],
    docs: m.docs || {},
    last_seen_at: m.lastSeenAt ? new Date(m.lastSeenAt).toISOString() : null,
    created_at: new Date(m.createdAt).toISOString(),
    updated_at: new Date(m.updatedAt).toISOString(),
  };
}

export const handler = wrapHandler(inner);

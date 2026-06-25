/**
 * GET /api/quotes/mine -- auth-gated list of quote requests owned by current user.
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

  const rows = await db.select().from(schema.quoteRequests)
    .where(or(
      eq(schema.quoteRequests.userId, userId),
      and(eq(schema.quoteRequests.email, auth.user.email), isNull(schema.quoteRequests.userId)),
    ))
    .orderBy(desc(schema.quoteRequests.createdAt))
    .limit(100);

  const quotes = rows.map((d) => ({
    id: d.quoteId || String(d.id),
    service: d.service,
    vehicle: d.vehicle,
    description: d.description,
    photo_count: d.photoCount ?? (Array.isArray(d.photos) ? d.photos.length : 0),
    status: d.status || "new",
    created_at: new Date(d.createdAt).toISOString(),
    is_owned: d.userId === userId,
  }));

  return jsonResponse(200, { ok: true, quotes });
};

export const handler = wrapHandler(inner);

/**
 * GET /api/admin/logins
 *  ?limit=50 (max 200)
 *  Returns recent admin sign-in events (newest first).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const limit = Math.min(Number(event.queryStringParameters?.limit || 50) || 50, 200);
  const rows = await db.select().from(schema.adminLogins)
    .orderBy(desc(schema.adminLogins.at))
    .limit(limit);

  return jsonResponse(200, {
    ok: true,
    logins: rows.map((d) => ({
      id: String(d.id),
      email: d.email,
      name: d.name,
      ip: d.ip,
      user_agent: d.userAgent,
      at: new Date(d.at).toISOString(),
    })),
  });
};

export const handler = wrapHandler(inner);

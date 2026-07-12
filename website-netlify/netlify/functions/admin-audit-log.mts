/**
 * Admin: system logs — the append-only admin action audit trail.
 *
 *   GET /api/admin/audit-log?limit=100&q=
 *       q matches action, admin email or target id.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc, ilike, or } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const params = event.queryStringParameters || {};
  const limit = Math.min(Number(params.limit || 100) || 100, 500);
  const q = (params.q || "").trim();

  const rows = await db.select().from(schema.adminAuditLog)
    .where(q ? or(
      ilike(schema.adminAuditLog.action, `%${q}%`),
      ilike(schema.adminAuditLog.adminEmail, `%${q}%`),
      ilike(schema.adminAuditLog.targetId, `%${q}%`),
    ) : undefined)
    .orderBy(desc(schema.adminAuditLog.createdAt))
    .limit(limit);

  return jsonResponse(200, {
    ok: true,
    entries: rows.map((r: typeof schema.adminAuditLog.$inferSelect) => ({
      id: r.id,
      admin_user_id: r.adminUserId,
      admin_email: r.adminEmail,
      action: r.action,
      target_id: r.targetId,
      meta: r.meta || {},
      ip: r.ipAddress || "",
      user_agent: r.userAgent || "",
      at: new Date(r.createdAt).toISOString(),
    })),
  });
};

export const handler = wrapHandler(inner);

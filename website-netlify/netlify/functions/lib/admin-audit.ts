/**
 * D — admin audit log writer.
 *
 * Append-only forensic trail of admin actions. Failure to write the log
 * MUST NOT block the admin operation — that's why this helper swallows
 * any error and only logs it.
 *
 * Usage:
 *   import { logAdminAction } from "./lib/admin-audit";
 *   await logAdminAction(event, auth.user, "services.create", String(serviceId), { slug });
 */
import type { HandlerEvent } from "@netlify/functions";
import { db, schema, getClientIp, header } from "./auth";

export type AdminActor = { id: number; email: string };

export async function logAdminAction(
  event: HandlerEvent,
  actor: AdminActor,
  action: string,
  targetId?: string | number | null,
  meta?: Record<string, unknown>,
): Promise<void> {
  try {
    await db.insert(schema.adminAuditLog).values({
      adminUserId: actor.id,
      adminEmail: actor.email || "",
      action,
      targetId: targetId == null ? null : String(targetId),
      meta: meta ?? {},
      ipAddress: getClientIp(event),
      userAgent: header(event, "user-agent") || null,
    });
  } catch (err) {
    // Never block the admin op — log and continue.
    console.warn("[admin-audit] write failed", action, err);
  }
}

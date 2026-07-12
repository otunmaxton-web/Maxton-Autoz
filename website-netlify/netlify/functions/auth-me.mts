import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { db, jsonResponse, methodNotAllowed, normalizeEmail, preflightOk, publicUser, requireAuth, schema } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;

  let user = auth.user;

  // SELF-HEAL (mirrors auth-login.mts): if the currently-authenticated user
  // is the configured ADMIN_EMAIL but their DB role got corrupted (e.g. the
  // old Pro-toggle bug demoted them to "mechanic"), restore role=admin. Only
  // triggers on the exact ADMIN_EMAIL, so no other account can be silently
  // escalated. Idempotent: no DB write if role is already "admin".
  const adminEmail = normalizeEmail(process.env.ADMIN_EMAIL || "admin@maxtonautoz.com");
  if (normalizeEmail(user.email) === adminEmail && user.role !== "admin") {
    try {
      await db.update(schema.users).set({ role: "admin" }).where(eq(schema.users.id, user.id));
      console.warn(`[auth] SELF-HEAL(me): restored role=admin for ${user.email} (was role=${user.role})`);
      user = { ...user, role: "admin" };
    } catch (err) {
      console.error("[auth] SELF-HEAL(me) failed", err);
    }
  }

  return jsonResponse(200, { ok: true, user: publicUser(user) });
};

export const handler = wrapHandler(inner);

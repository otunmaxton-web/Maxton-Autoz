/**
 * POST /api/auth/logout-all
 *
 * Invalidates EVERY active refresh token for the authenticated user by
 * clearing `users.refresh_token_hash`. The next refresh attempt from any
 * device will return 401 and force re-login.
 *
 * Access tokens remain valid until they naturally expire (15min default) -
 * this is acceptable for an emergency logout because the refresh chain is
 * broken, so no new access tokens can be issued.
 *
 * Auth: Bearer access token (any valid user can log themselves out everywhere).
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { CORS, db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  const userId = Number(auth.user.id);

  await db.update(schema.users)
    .set({ refreshTokenHash: null })
    .where(eq(schema.users.id, userId));

  log.info("logout-all", { event, user: String(userId), role: auth.user.role });

  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json", ...CORS },
    body: JSON.stringify({ ok: true, message: "All sessions invalidated. Sign in again on each device." }),
  };
};

export const handler = wrapHandler(inner);

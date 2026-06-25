import type { Handler, HandlerEvent } from "@netlify/functions";
import { jsonResponse, methodNotAllowed, preflightOk, publicUser, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();
  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  return jsonResponse(200, { ok: true, user: publicUser(auth.user) });
};

export const handler = wrapHandler(inner);

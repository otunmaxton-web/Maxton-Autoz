import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  authResponse, getClientIp, getRefreshTokenFromRequest, getUserByEmail, jsonResponse, methodNotAllowed,
  preflightOk, publicUser, rateLimit, sha256Hex, shouldUseCookieAuth, issueTokenPair, setRefreshTokenHash,
  verifyRefreshToken,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  // Throttle refresh storms / spray attacks: 30/min per IP.
  const rl = await rateLimit(`refresh:${getClientIp(event)}`, 30, 60);
  if (!rl.ok) {
    return jsonResponse(429, { ok: false, error: "rate_limited", retry_after: rl.retryAfterSeconds });
  }

  const refreshToken = getRefreshTokenFromRequest(event);
  if (!refreshToken) return jsonResponse(400, { ok: false, error: "refresh_token_required" });

  try {
    const payload = await verifyRefreshToken(refreshToken);
    const user = await getUserByEmail(String(payload.email || ""));
    if (!user) return jsonResponse(401, { ok: false, error: "invalid_refresh" });
    if (!user.refreshTokenHash || user.refreshTokenHash !== sha256Hex(refreshToken)) {
      // Token reuse: nuke server-side hash to force re-login on all devices.
      await setRefreshTokenHash(user.id, null);
      return jsonResponse(401, { ok: false, error: "refresh_reused" });
    }
    const tokens = await issueTokenPair(user);
    await setRefreshTokenHash(user.id, tokens.refreshTokenHash);
    return authResponse(publicUser(user), tokens, shouldUseCookieAuth(event));
  } catch {
    return jsonResponse(401, { ok: false, error: "invalid_refresh" });
  }
};

export const handler = wrapHandler(inner);

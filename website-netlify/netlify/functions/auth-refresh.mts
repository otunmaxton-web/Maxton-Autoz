import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  authResponse, getDb, getRefreshTokenFromRequest, jsonResponse, methodNotAllowed,
  preflightOk, publicUser, sha256Hex, shouldUseCookieAuth, issueTokenPair,
  type UserRecord, verifyRefreshToken,
} from "./lib/auth";

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const refreshToken = getRefreshTokenFromRequest(event);
  if (!refreshToken) return jsonResponse(400, { ok: false, error: "refresh_token_required" });

  try {
    const payload = await verifyRefreshToken(refreshToken);
    const db = await getDb();
    const users = db.collection<UserRecord>("users");
    const user = await users.findOne({ email: String(payload.email || "") });
    if (!user) return jsonResponse(401, { ok: false, error: "invalid_refresh" });
    if (!user.refresh_token_hash || user.refresh_token_hash !== sha256Hex(refreshToken)) {
      // Token reuse: nuke server-side hash to force re-login.
      await users.updateOne({ _id: user._id }, { $set: { refresh_token_hash: null } });
      return jsonResponse(401, { ok: false, error: "refresh_reused" });
    }
    const tokens = await issueTokenPair(user);
    await users.updateOne({ _id: user._id }, { $set: { refresh_token_hash: tokens.refreshTokenHash } });
    return authResponse(publicUser(user), tokens, shouldUseCookieAuth(event));
  } catch {
    return jsonResponse(401, { ok: false, error: "invalid_refresh" });
  }
};

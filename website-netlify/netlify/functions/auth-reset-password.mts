import type { Handler, HandlerEvent } from "@netlify/functions";
import {
  bcryptHashPassword, getDb, jsonResponse, methodNotAllowed, parseBody, preflightOk,
  type UserRecord, verifyResetToken,
} from "./lib/auth";

export const handler: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const body = parseBody<{ reset_token?: string; new_password?: string }>(event);
  const token = String(body?.reset_token ?? "").trim();
  const newPassword = String(body?.new_password ?? "");
  if (!token) return jsonResponse(400, { ok: false, error: "reset_token_required" });
  if (newPassword.length < 8 || newPassword.length > 72) {
    return jsonResponse(400, { ok: false, error: "password_too_weak" });
  }

  try {
    const payload = await verifyResetToken(token);
    const email = String(payload.email || "");
    const db = await getDb();
    const users = db.collection<UserRecord>("users");
    const user = await users.findOne({ email });
    if (!user) return jsonResponse(400, { ok: false, error: "invalid_reset" });
    const password_hash = await bcryptHashPassword(newPassword);
    await users.updateOne(
      { _id: user._id },
      { $set: { password_hash, refresh_token_hash: null } },
    );
    console.log(`[auth] password_reset_complete email=${email}`);
    return jsonResponse(200, { ok: true, message: "Password updated. Please sign in." });
  } catch {
    return jsonResponse(400, { ok: false, error: "invalid_reset" });
  }
};

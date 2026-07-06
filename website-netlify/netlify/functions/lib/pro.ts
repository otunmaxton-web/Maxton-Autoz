/**
 * Shared helpers for the /api/pro/* endpoints.
 *
 *   getOrCreatePro(userId)  → finds or creates a mechanics + wallet + profile
 *                             stub row for a user. Idempotent.
 *   platformFeeKobo(amount) → 15% cut, ceil to the nearest kobo.
 *   payoutKobo(amount)      → amount minus platformFeeKobo.
 *   requirePro(event)       → requireAuth() + must have a mechanics row.
 *   requireOnlinePro(event) → requirePro() + status='approved' AND online=true.
 */
import type { HandlerEvent } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { db, schema, jsonResponse, requireAuth } from "./auth";

export const PLATFORM_FEE_BPS = 1500; // 15.00%

export function platformFeeKobo(amountKobo: number): number {
  if (!amountKobo || amountKobo <= 0) return 0;
  return Math.ceil((amountKobo * PLATFORM_FEE_BPS) / 10000);
}
export function payoutKobo(amountKobo: number): number {
  return Math.max(0, (amountKobo || 0) - platformFeeKobo(amountKobo));
}

export async function getOrCreatePro(userId: number): Promise<{
  mechanicId: number;
  status: string;
  online: boolean;
}> {
  const existing = await db.select().from(schema.mechanics).where(eq(schema.mechanics.userId, userId)).limit(1);
  let mechanicRow = existing[0];
  if (!mechanicRow) {
    const inserted = await db
      .insert(schema.mechanics)
      .values({ userId, status: "pending", online: false })
      .returning();
    mechanicRow = inserted[0];
  }

  // Ensure wallet row exists.
  const wallet = await db.select().from(schema.professionalWallets).where(eq(schema.professionalWallets.mechanicId, mechanicRow.id)).limit(1);
  if (!wallet[0]) {
    await db.insert(schema.professionalWallets).values({ mechanicId: mechanicRow.id });
  }

  // Ensure profile row exists.
  const profile = await db.select().from(schema.professionalProfiles).where(eq(schema.professionalProfiles.mechanicId, mechanicRow.id)).limit(1);
  if (!profile[0]) {
    await db.insert(schema.professionalProfiles).values({ mechanicId: mechanicRow.id });
  }

  return { mechanicId: mechanicRow.id, status: mechanicRow.status, online: mechanicRow.online };
}

type ProAuth = { user: any; userId: number; mechanicId: number; status: string; online: boolean };
type ProError = { error: ReturnType<typeof jsonResponse> };

export async function requirePro(event: HandlerEvent): Promise<ProAuth | ProError> {
  const auth = await requireAuth(event);
  if ("error" in auth && auth.error) return { error: auth.error };
  const authed = auth as Extract<typeof auth, { user: any }>;
  const uid = Number(authed.user.id);
  if (!Number.isFinite(uid)) {
    return { error: jsonResponse(401, { ok: false, error: "unauthenticated" }) };
  }
  const pro = await getOrCreatePro(uid);
  return { user: authed.user, userId: uid, mechanicId: pro.mechanicId, status: pro.status, online: pro.online };
}

export async function requireOnlinePro(event: HandlerEvent): Promise<ProAuth | ProError> {
  const p = await requirePro(event);
  if ("error" in p) return p;
  if (p.status !== "approved") {
    return { error: jsonResponse(403, { ok: false, error: "not_approved", status: p.status }) };
  }
  if (!p.online) {
    return { error: jsonResponse(409, { ok: false, error: "offline" }) };
  }
  return p;
}
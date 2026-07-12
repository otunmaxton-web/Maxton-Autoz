/**
 * Admin: professional wallet balances + transaction ledger.
 *
 *   GET /api/admin/wallets?q=                  → { ok, wallets }
 *   GET /api/admin/wallets?mechanic_id=N       → { ok, wallet, transactions }
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { desc, eq, ilike, or } from "drizzle-orm";
import { db, schema, jsonResponse, methodNotAllowed, preflightOk, requireAuth } from "./lib/auth";
import { wrapHandler } from "./lib/wrap";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();
  const auth = await requireAuth(event, { admin: true });
  if ("error" in auth) return auth.error;

  const params = event.queryStringParameters || {};
  const mechanicId = Number(params.mechanic_id || "");

  // Single wallet + ledger.
  if (Number.isInteger(mechanicId) && mechanicId > 0) {
    const [wallet] = await db.select().from(schema.professionalWallets)
      .where(eq(schema.professionalWallets.mechanicId, mechanicId)).limit(1);
    const txns = await db.select().from(schema.professionalTransactions)
      .where(eq(schema.professionalTransactions.mechanicId, mechanicId))
      .orderBy(desc(schema.professionalTransactions.createdAt))
      .limit(100);
    return jsonResponse(200, {
      ok: true,
      wallet: wallet ? serializeWallet(wallet) : null,
      transactions: txns.map((t: typeof schema.professionalTransactions.$inferSelect) => ({
        id: t.id,
        job_id: t.jobId,
        type: t.type,
        amount_kobo: Number(t.amountKobo),
        description: t.description,
        created_at: new Date(t.createdAt).toISOString(),
      })),
    });
  }

  // List all wallets joined with pro identity.
  const q = (params.q || "").trim();
  const rows = await db
    .select({
      wallet: schema.professionalWallets,
      mechanic_status: schema.mechanics.status,
      pro_name: schema.users.name,
      pro_email: schema.users.email,
    })
    .from(schema.professionalWallets)
    .leftJoin(schema.mechanics, eq(schema.mechanics.id, schema.professionalWallets.mechanicId))
    .leftJoin(schema.users, eq(schema.users.id, schema.mechanics.userId))
    .where(q ? or(ilike(schema.users.email, `%${q}%`), ilike(schema.users.name, `%${q}%`)) : undefined)
    .orderBy(desc(schema.professionalWallets.lifetimeKobo))
    .limit(200);

  return jsonResponse(200, {
    ok: true,
    wallets: rows.map((r: any) => ({
      ...serializeWallet(r.wallet),
      mechanic_status: r.mechanic_status || "unknown",
      pro_name: r.pro_name || "",
      pro_email: r.pro_email || "",
    })),
  });
};

function serializeWallet(w: typeof schema.professionalWallets.$inferSelect) {
  return {
    id: w.id,
    mechanic_id: w.mechanicId,
    available_kobo: Number(w.availableKobo),
    pending_kobo: Number(w.pendingKobo),
    lifetime_kobo: Number(w.lifetimeKobo),
    tips_kobo: Number(w.tipsKobo),
    updated_at: new Date(w.updatedAt).toISOString(),
  };
}

export const handler = wrapHandler(inner);

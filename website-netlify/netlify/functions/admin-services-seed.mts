/**
 * POST /api/admin/services/seed
 *
 * Admin-only bulk-seed of the service catalog. Idempotent -- uses
 * INSERT ... ON CONFLICT DO UPDATE on the unique `slug` column. Safe to
 * call repeatedly after deploy to refresh prices / ETAs from the static
 * seed file.
 *
 * Use case: bootstrap a freshly-migrated Postgres database, or roll out
 * pricing changes without a code redeploy.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { sql } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
  requireAuth,
} from "./lib/auth";
import { isAdmin } from "./lib/roles";
import { wrapHandler } from "./lib/wrap";
import { log } from "./lib/logger";
import { SERVICE_SEED } from "../../lib/service-seed";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "POST") return methodNotAllowed();

  const auth = await requireAuth(event);
  if ("error" in auth) return auth.error;
  if (!isAdmin(auth.user.role)) return jsonResponse(403, { ok: false, error: "forbidden" });

  let rootsUpserted = 0;
  let subsUpserted = 0;
  const now = new Date();

  for (let i = 0; i < SERVICE_SEED.length; i++) {
    const s = SERVICE_SEED[i];
    await db.insert(schema.services).values({
      slug: s.slug,
      parentSlug: null,
      category: s.category,
      name: s.name,
      description: s.description,
      icon: s.icon,
      basePriceKobo: s.base_price_kobo,
      etaMin: s.eta_min,
      active: true,
      position: i,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: schema.services.slug,
      set: {
        category: s.category, name: s.name, description: s.description,
        icon: s.icon, basePriceKobo: s.base_price_kobo, etaMin: s.eta_min,
        position: i, updatedAt: now,
      },
    });
    rootsUpserted++;

    for (let j = 0; j < (s.subservices || []).length; j++) {
      const sub = s.subservices![j];
      await db.insert(schema.services).values({
        slug: sub.slug,
        parentSlug: s.slug,
        category: s.category,
        name: sub.name,
        description: sub.description,
        icon: s.icon,
        basePriceKobo: sub.base_price_kobo,
        marketLowKobo: sub.market_low_kobo,
        marketHighKobo: sub.market_high_kobo,
        etaMin: sub.eta_min,
        active: true,
        position: j,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: schema.services.slug,
        set: {
          parentSlug: s.slug, category: s.category, name: sub.name,
          description: sub.description, basePriceKobo: sub.base_price_kobo,
          marketLowKobo: sub.market_low_kobo, marketHighKobo: sub.market_high_kobo,
          etaMin: sub.eta_min, position: j, updatedAt: now,
        },
      });
      subsUpserted++;
    }
  }

  // Touch sql so the import isn't tree-shaken away in future revs.
  void sql;

  log.info("services-seeded", { event, user: String(auth.user.id), roots: rootsUpserted, subs: subsUpserted });
  return jsonResponse(200, { ok: true, roots_upserted: rootsUpserted, subservices_upserted: subsUpserted });
};

export const handler = wrapHandler(inner);

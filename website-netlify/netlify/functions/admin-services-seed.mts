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
import { sql, eq } from "drizzle-orm";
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
  let featuresInserted = 0;
  const now = new Date();

  for (let i = 0; i < SERVICE_SEED.length; i++) {
    const s = SERVICE_SEED[i];
    await db.insert(schema.services).values({
      slug: s.slug,
      parentSlug: null,
      category: s.category,
      name: s.name,
      shortDescription: s.short_description,
      description: s.description,
      icon: s.icon,
      imageUrl: s.image_url || "",
      basePriceKobo: null,
      etaMin: null,
      active: true,
      position: i,
      updatedAt: now,
    }).onConflictDoUpdate({
      target: schema.services.slug,
      set: {
        category: s.category, name: s.name,
        shortDescription: s.short_description, description: s.description,
        icon: s.icon, imageUrl: s.image_url || "",
        position: i, updatedAt: now,
      },
    });
    rootsUpserted++;

    for (let j = 0; j < (s.subservices || []).length; j++) {
      const sub = s.subservices[j];
      await db.insert(schema.services).values({
        slug: sub.slug,
        parentSlug: s.slug,
        category: s.category,
        name: sub.name,
        shortDescription: sub.short_description,
        description: sub.description,
        icon: s.icon,
        basePriceKobo: sub.base_price_kobo,
        marketLowKobo: sub.min_price_kobo,
        marketHighKobo: sub.max_price_kobo,
        weeklyPriceKobo: sub.weekly_price_kobo ?? null,
        monthlyPriceKobo: sub.monthly_price_kobo ?? null,
        customQuote: sub.custom_quote ?? false,
        etaMin: sub.estimated_duration_min,
        bookingFields: sub.booking_fields ?? [],
        active: true,
        position: j,
        updatedAt: now,
      }).onConflictDoUpdate({
        target: schema.services.slug,
        set: {
          parentSlug: s.slug, category: s.category, name: sub.name,
          shortDescription: sub.short_description, description: sub.description,
          basePriceKobo: sub.base_price_kobo,
          marketLowKobo: sub.min_price_kobo, marketHighKobo: sub.max_price_kobo,
          weeklyPriceKobo: sub.weekly_price_kobo ?? null,
          monthlyPriceKobo: sub.monthly_price_kobo ?? null,
          customQuote: sub.custom_quote ?? false,
          etaMin: sub.estimated_duration_min,
          bookingFields: sub.booking_fields ?? [],
          position: j, updatedAt: now,
        },
      });
      subsUpserted++;

      // Features: hard-reset to match seed (delete + reinsert). This keeps
      // the admin seed idempotent so price-rev runs always reflect the
      // current static seed exactly.
      if (sub.features && sub.features.length > 0) {
        await db.delete(schema.serviceFeatures).where(eq(schema.serviceFeatures.serviceSlug, sub.slug));
        for (let k = 0; k < sub.features.length; k++) {
          await db.insert(schema.serviceFeatures).values({
            serviceSlug: sub.slug,
            featureName: sub.features[k],
            displayOrder: k,
            updatedAt: now,
          });
          featuresInserted++;
        }
      }
    }
  }

  // Touch sql so the import isn't tree-shaken away in future revs.
  void sql;

  log.info("services-seeded", { event, user: String(auth.user.id), roots: rootsUpserted, subs: subsUpserted, features: featuresInserted });
  return jsonResponse(200, { ok: true, roots_upserted: rootsUpserted, subservices_upserted: subsUpserted, features_inserted: featuresInserted });
};

export const handler = wrapHandler(inner);

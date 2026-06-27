/**
 * GET /api/v2/services
 *
 * Public endpoint -- returns the service catalog as a nested tree.
 *
 *   {
 *     ok: true,
 *     services: [
 *       { slug, category, name, description, icon, base_price_kobo, eta_min,
 *         subservices: [ { slug, name, description, base_price_kobo,
 *                          market_low_kobo, market_high_kobo, eta_min } ] }
 *     ]
 *   }
 *
 * Reads from the `services` table. If the table is empty (e.g. fresh deploy),
 * falls back to the static seed so the mobile/web UI is never empty.
 *
 * No auth required -- catalog is public so customers can browse before login.
 */
import type { Handler, HandlerEvent } from "@netlify/functions";
import { asc, eq, isNull } from "drizzle-orm";
import {
  db,
  schema,
  jsonResponse,
  methodNotAllowed,
  preflightOk,
} from "./lib/auth";
import { wrapHandler } from "./lib/wrap";
import { SERVICE_SEED } from "../../lib/service-seed";

const inner: Handler = async (event: HandlerEvent) => {
  if (event.httpMethod === "OPTIONS") return preflightOk();
  if (event.httpMethod !== "GET") return methodNotAllowed();

  const allRows = await db.select().from(schema.services).where(eq(schema.services.active, true)).orderBy(asc(schema.services.position), asc(schema.services.id));
  if (allRows.length === 0) {
    // Fallback: serve the static seed so first-deploy doesn't show an empty catalog.
    return jsonResponse(200, { ok: true, source: "seed_fallback", services: SERVICE_SEED.map(normaliseSeed) });
  }

  const roots = allRows.filter((r) => !r.parentSlug);
  const bySlug = new Map(roots.map((r) => [r.slug, { ...serviceRow(r), subservices: [] as ReturnType<typeof subRow>[] }]));
  for (const r of allRows) {
    if (!r.parentSlug) continue;
    const parent = bySlug.get(r.parentSlug);
    if (parent) parent.subservices.push(subRow(r));
  }

  // Defensive sort of subservices by position then id.
  for (const v of bySlug.values()) v.subservices.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));

  // Touch isNull so the import doesn't get tree-shaken if used elsewhere later.
  void isNull;

  return jsonResponse(200, { ok: true, source: "db", services: Array.from(bySlug.values()) });
};

function serviceRow(r: typeof schema.services.$inferSelect) {
  return {
    id: String(r.id),
    slug: r.slug,
    category: r.category,
    name: r.name,
    description: r.description,
    icon: r.icon,
    base_price_kobo: r.basePriceKobo,
    eta_min: r.etaMin,
    active: r.active,
  };
}
function subRow(r: typeof schema.services.$inferSelect) {
  return {
    id: String(r.id),
    slug: r.slug,
    parent_slug: r.parentSlug || "",
    name: r.name,
    description: r.description,
    base_price_kobo: r.basePriceKobo,
    market_low_kobo: r.marketLowKobo,
    market_high_kobo: r.marketHighKobo,
    eta_min: r.etaMin,
    position: r.position,
  };
}

function normaliseSeed(s: typeof SERVICE_SEED[number]) {
  return {
    slug: s.slug,
    category: s.category,
    name: s.name,
    description: s.description,
    icon: s.icon,
    base_price_kobo: s.base_price_kobo,
    eta_min: s.eta_min,
    active: true,
    subservices: (s.subservices || []).map((sub, i) => ({
      slug: sub.slug,
      parent_slug: s.slug,
      name: sub.name,
      description: sub.description,
      base_price_kobo: sub.base_price_kobo,
      market_low_kobo: sub.market_low_kobo,
      market_high_kobo: sub.market_high_kobo,
      eta_min: sub.eta_min,
      position: i,
    })),
  };
}

export const handler = wrapHandler(inner);

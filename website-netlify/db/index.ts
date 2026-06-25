/**
 * Drizzle client backed by the Netlify Database (managed Postgres).
 * Connection is configured automatically by the netlify-db adapter — no
 * connection string required. Imported by every Netlify Function that touches
 * persistent data.
 */
import { drizzle } from "drizzle-orm/netlify-db";
import * as schema from "./schema.js";

export const db = drizzle({ schema });
export { schema };

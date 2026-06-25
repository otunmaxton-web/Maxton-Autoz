/**
 * Drizzle client backed by the Netlify Database (managed Postgres).
 *
 * Lazy-initialised so that a missing `NETLIFY_DB_URL` env var becomes a
 * runtime error inside the handler (caught by `wrapHandler` -> friendly
 * 503 JSON) instead of a module-import crash that bubbles up as a raw 502.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import { drizzle } from "drizzle-orm/netlify-db";
import * as schema from "./schema.js";

// We type `db` loosely with `any` because drizzle/netlify-db returns a union
// type that doesn't play nicely with a `let _client: typeof drizzle return`.
// Every caller passes through Drizzle's type-checked query builders anyway.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getClient(): any {
  if (_client) return _client;
  if (!process.env.NETLIFY_DB_URL && !process.env.NETLIFY_DATABASE_URL) {
    throw new Error(
      "Missing env var: NETLIFY_DB_URL (or NETLIFY_DATABASE_URL). " +
      "Provision a Netlify Database (Netlify Dashboard \u2192 Site \u2192 Database) " +
      "or set NETLIFY_DB_URL to a Postgres connection string.",
    );
  }
  _client = drizzle({ schema });
  return _client;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const db: any = new Proxy({}, {
  get(_t, prop) {
    const client = getClient();
    const value = client[prop];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export { schema };

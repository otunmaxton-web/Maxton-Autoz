import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  // MUST be this path for Netlify to auto-apply migrations on deploy.
  out: "netlify/database/migrations",
});

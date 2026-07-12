-- Admin dashboard restore (2026-06): site-wide settings key/value store.
-- Keys are whitelisted in netlify/functions/admin-settings.mts.
-- Idempotent: safe to re-apply.

CREATE TABLE IF NOT EXISTS "site_settings" (
        "key" text PRIMARY KEY,
        "value" text DEFAULT '' NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

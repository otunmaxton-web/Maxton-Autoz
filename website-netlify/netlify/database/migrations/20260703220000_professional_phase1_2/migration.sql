-- Professional ("I'm A Pro") Phase 1 & 2 tables.
-- Idempotent: safe to re-apply.

CREATE TABLE IF NOT EXISTS "professional_wallets" (
        "id" serial PRIMARY KEY,
        "mechanic_id" integer NOT NULL UNIQUE,
        "available_kobo" bigint DEFAULT 0 NOT NULL,
        "pending_kobo" bigint DEFAULT 0 NOT NULL,
        "lifetime_kobo" bigint DEFAULT 0 NOT NULL,
        "tips_kobo" bigint DEFAULT 0 NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "professional_transactions" (
        "id" serial PRIMARY KEY,
        "mechanic_id" integer NOT NULL,
        "job_id" integer,
        "type" text NOT NULL,
        "amount_kobo" bigint NOT NULL,
        "description" text DEFAULT '' NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pro_txn_mechanic_idx" ON "professional_transactions" ("mechanic_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "professional_documents" (
        "id" serial PRIMARY KEY,
        "mechanic_id" integer NOT NULL,
        "doc_type" text NOT NULL,
        "data_url" text DEFAULT '' NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "review_note" text DEFAULT '' NOT NULL,
        "reviewed_by_user_id" integer,
        "uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
        "reviewed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pro_docs_mechanic_idx" ON "professional_documents" ("mechanic_id","doc_type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pro_docs_status_idx" ON "professional_documents" ("status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "professional_ratings" (
        "id" serial PRIMARY KEY,
        "mechanic_id" integer NOT NULL,
        "job_id" integer NOT NULL,
        "customer_user_id" integer,
        "stars" integer NOT NULL,
        "review" text DEFAULT '' NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pro_ratings_mechanic_idx" ON "professional_ratings" ("mechanic_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pro_ratings_job_idx" ON "professional_ratings" ("job_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "professional_withdrawals" (
        "id" serial PRIMARY KEY,
        "mechanic_id" integer NOT NULL,
        "amount_kobo" bigint NOT NULL,
        "fee_kobo" bigint DEFAULT 0 NOT NULL,
        "method" text DEFAULT 'bank_transfer' NOT NULL,
        "bank_name" text DEFAULT '' NOT NULL,
        "account_number" text DEFAULT '' NOT NULL,
        "account_name" text DEFAULT '' NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "admin_note" text DEFAULT '' NOT NULL,
        "resolved_by_user_id" integer,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "resolved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pro_withdrawal_mechanic_idx" ON "professional_withdrawals" ("mechanic_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pro_withdrawal_status_idx" ON "professional_withdrawals" ("status","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "professional_profiles" (
        "id" serial PRIMARY KEY,
        "mechanic_id" integer NOT NULL UNIQUE,
        "address" text DEFAULT '' NOT NULL,
        "city" text DEFAULT '' NOT NULL,
        "state" text DEFAULT '' NOT NULL,
        "category" text DEFAULT '' NOT NULL,
        "bank_name" text DEFAULT '' NOT NULL,
        "account_number" text DEFAULT '' NOT NULL,
        "account_name" text DEFAULT '' NOT NULL,
        "emergency_contact_name" text DEFAULT '' NOT NULL,
        "emergency_contact_phone" text DEFAULT '' NOT NULL,
        "onboarding_step" integer DEFAULT 0 NOT NULL,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

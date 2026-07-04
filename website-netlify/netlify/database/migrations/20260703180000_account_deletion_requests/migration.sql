-- Account deletion requests queue. Filed by the public /delete-account
-- form (Google Play + Apple review requirement). Admin approves/rejects.
-- Idempotent: safe to re-apply.

CREATE TABLE IF NOT EXISTS "account_deletion_requests" (
        "id" serial PRIMARY KEY,
        "user_id" integer,
        "name" text NOT NULL,
        "email" text NOT NULL,
        "phone" text DEFAULT '' NOT NULL,
        "reason" text DEFAULT '' NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "admin_note" text DEFAULT '' NOT NULL,
        "resolved_by_user_id" integer,
        "ip_address" text,
        "user_agent" text,
        "created_at" timestamp with time zone DEFAULT now() NOT NULL,
        "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "acct_del_status_idx" ON "account_deletion_requests" ("status","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "acct_del_email_idx" ON "account_deletion_requests" ("email");

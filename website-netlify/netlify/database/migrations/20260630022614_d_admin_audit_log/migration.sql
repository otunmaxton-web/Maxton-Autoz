-- D — admin_audit_log table for forensic admin-action trail.
-- Idempotent: production may already have related objects from earlier migrations.

CREATE TABLE IF NOT EXISTS "admin_audit_log" (
	"id" serial PRIMARY KEY,
	"admin_user_id" integer NOT NULL,
	"admin_email" text DEFAULT '' NOT NULL,
	"action" text NOT NULL,
	"target_id" text,
	"meta" jsonb DEFAULT '{}' NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_audit_admin_idx"  ON "admin_audit_log" ("admin_user_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "admin_audit_action_idx" ON "admin_audit_log" ("action","created_at");

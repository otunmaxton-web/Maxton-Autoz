CREATE TABLE "services" (
	"id" serial PRIMARY KEY,
	"slug" text NOT NULL UNIQUE,
	"parent_slug" text,
	"category" text DEFAULT '' NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"icon" text DEFAULT '' NOT NULL,
	"base_price_kobo" bigint,
	"market_low_kobo" bigint,
	"market_high_kobo" bigint,
	"eta_min" integer,
	"active" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "services_parent_idx" ON "services" ("parent_slug","position");--> statement-breakpoint
CREATE INDEX "services_category_idx" ON "services" ("category","active");
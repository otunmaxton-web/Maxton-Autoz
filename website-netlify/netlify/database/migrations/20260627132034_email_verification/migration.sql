ALTER TABLE "users" ADD COLUMN "email_verified" boolean DEFAULT false NOT NULL;
--> backfill: every account that already existed pre-verification predates the
--> feature and is considered grandfathered-in (admin + early-adopter users).
UPDATE "users" SET "email_verified" = true WHERE "created_at" < NOW();
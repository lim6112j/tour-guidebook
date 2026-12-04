DROP INDEX "versions_trip_idx";--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN "max_attempts" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN "next_attempt_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN "lease_token" text;--> statement-breakpoint
ALTER TABLE "generation_jobs" ADD COLUMN "base_version_id" text;--> statement-breakpoint
CREATE UNIQUE INDEX "versions_trip_number_unique" ON "trip_versions" USING btree ("trip_id","version_number");
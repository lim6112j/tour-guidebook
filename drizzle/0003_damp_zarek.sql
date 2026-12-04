CREATE TABLE "asset_cleanup_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"asset_key" text NOT NULL,
	"user_id" text NOT NULL,
	"trip_id" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone,
	"lease_token" text,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "cleanup_status_next_idx" ON "asset_cleanup_jobs" USING btree ("status","next_attempt_at");
CREATE TABLE "onbid_sync_jobs" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"notice_id" text,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"next_page" integer DEFAULT 1 NOT NULL,
	"total" integer,
	"available_at" timestamp with time zone NOT NULL,
	"lease_token" text,
	"lease_until" timestamp with time zone,
	"failures" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"last_success_at" timestamp with time zone,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sync_runs" ADD COLUMN "progress" jsonb;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD COLUMN "errorCode" text;--> statement-breakpoint
CREATE INDEX "onbid_sync_jobs_due_idx" ON "onbid_sync_jobs" USING btree ("available_at");
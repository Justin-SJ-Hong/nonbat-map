CREATE TABLE "sync_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"started" timestamp with time zone NOT NULL,
	"finished" timestamp with time zone,
	"status" text NOT NULL,
	"records" integer DEFAULT 0 NOT NULL
);

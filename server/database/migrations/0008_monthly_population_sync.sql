CREATE TABLE "population_sync_parts" (
	"month" text NOT NULL,
	"province" text NOT NULL,
	"counts" jsonb,
	"attemptedAt" timestamp with time zone,
	"lastError" text,
	CONSTRAINT "population_sync_parts_month_province_pk" PRIMARY KEY("month","province")
);

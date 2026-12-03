CREATE TABLE "listings" (
	"id" text PRIMARY KEY NOT NULL,
	"region" text NOT NULL,
	"town" text NOT NULL,
	"land" text NOT NULL,
	"price" bigint,
	"area" double precision,
	"comparableArea" boolean NOT NULL,
	"priceLabel" text NOT NULL,
	"status" text NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"checkedAt" timestamp with time zone NOT NULL,
	"source" text NOT NULL,
	"url" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "population_monthly" (
	"region" text NOT NULL,
	"month" text NOT NULL,
	"residents" integer NOT NULL,
	CONSTRAINT "population_monthly_region_month_pk" PRIMARY KEY("region","month")
);
--> statement-breakpoint
CREATE TABLE "land_trades" (
	"id" text PRIMARY KEY NOT NULL,
	"region" text NOT NULL,
	"town" text NOT NULL,
	"land" text NOT NULL,
	"month" text NOT NULL,
	"area" double precision NOT NULL,
	"price" bigint NOT NULL
);

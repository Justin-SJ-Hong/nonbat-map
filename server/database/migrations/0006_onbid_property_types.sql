ALTER TABLE "listings" ADD COLUMN "propertyType" text DEFAULT '0010' NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "bundled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "itemNumber" text;
CREATE TABLE "catalog_day" (
	"day" text PRIMARY KEY NOT NULL,
	"tour_calls" integer DEFAULT 0 NOT NULL,
	"list_attempts" integer DEFAULT 0 NOT NULL,
	"tour_stopped" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "catalog_meta" (
	"id" integer PRIMARY KEY NOT NULL,
	"warmed_at" timestamp with time zone,
	"list_calls" integer DEFAULT 0 NOT NULL
);

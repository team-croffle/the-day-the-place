CREATE TYPE "public"."plan_visibility" AS ENUM('private', 'link', 'public');--> statement-breakpoint
CREATE TABLE "plan_stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"plan_id" uuid NOT NULL,
	"on_date" date NOT NULL,
	"position" integer NOT NULL,
	"source" "place_source" NOT NULL,
	"place_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" "place_kind" NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"image_url" text
);
--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"starts_on" date NOT NULL,
	"ends_on" date NOT NULL,
	"visibility" "plan_visibility" DEFAULT 'private' NOT NULL,
	"share_token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "plan_stops" ADD CONSTRAINT "plan_stops_plan_id_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_stops_order" ON "plan_stops" USING btree ("plan_id","on_date","position");--> statement-breakpoint
CREATE UNIQUE INDEX "plan_stops_place" ON "plan_stops" USING btree ("plan_id","on_date","source","place_id");--> statement-breakpoint
CREATE INDEX "plan_stops_plan_idx" ON "plan_stops" USING btree ("plan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "plans_share_token" ON "plans" USING btree ("share_token");--> statement-breakpoint
CREATE INDEX "plans_user_updated_idx" ON "plans" USING btree ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "plans_visibility_updated_idx" ON "plans" USING btree ("visibility","updated_at");
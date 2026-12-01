CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source" "place_source" NOT NULL,
	"place_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" "place_kind" NOT NULL,
	"body" text NOT NULL,
	"visit_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"source" "place_source" NOT NULL,
	"place_id" text NOT NULL,
	"name" text NOT NULL,
	"kind" "place_kind" NOT NULL,
	"visited_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_visit_id_visits_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_visit_id" ON "reviews" USING btree ("visit_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_one_unverified" ON "reviews" USING btree ("user_id","source","place_id") WHERE "reviews"."visit_id" is null;--> statement-breakpoint
CREATE INDEX "reviews_place_idx" ON "reviews" USING btree ("source","place_id","created_at");--> statement-breakpoint
CREATE INDEX "visits_user_place_idx" ON "visits" USING btree ("user_id","source","place_id","visited_at");
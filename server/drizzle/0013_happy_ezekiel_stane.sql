CREATE TYPE "public"."plan_transport" AS ENUM('car', 'transit', 'walk');--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "transport" "plan_transport" DEFAULT 'car' NOT NULL;
-- Approval gate on Poppynz's own requirements, country-scoped checks, admin
-- controls for mistaken Credibled orders.

-- An admin may approve on an approved criminal record check document while a
-- Credibled order is still open; that verdict is recorded as attested.
ALTER TYPE "app_db"."safety_verification_route" ADD VALUE IF NOT EXISTS 'admin_attested';--> statement-breakpoint

-- Where a check applies. Null = everywhere; '*' = any country outside the
-- applicant's own (a generic international check).
ALTER TABLE "app_db"."kyc_document_types" ADD COLUMN "country_code" text;--> statement-breakpoint
ALTER TABLE "app_db"."kyc_document_types" ADD COLUMN "province_code" text;--> statement-breakpoint

-- "Have you lived outside Canada in the last 5 years?" Null = unanswered.
ALTER TABLE "app_db"."user_profile" ADD COLUMN "lived_abroad_countries" text[];--> statement-breakpoint

ALTER TABLE "app_db"."check_order_items" ADD COLUMN "not_applicable_at" timestamp;--> statement-breakpoint

CREATE TABLE "app_db"."safety_audit_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" text NOT NULL,
	"actor_user_id" text,
	"action" text NOT NULL,
	"check_order_id" uuid,
	"check_order_item_id" uuid,
	"reason" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "app_db"."safety_audit_events" ADD CONSTRAINT "safety_audit_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."safety_audit_events" ADD CONSTRAINT "safety_audit_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."safety_audit_events" ADD CONSTRAINT "safety_audit_events_check_order_id_check_orders_id_fk" FOREIGN KEY ("check_order_id") REFERENCES "app_db"."check_orders"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."safety_audit_events" ADD CONSTRAINT "safety_audit_events_check_order_item_id_check_order_items_id_fk" FOREIGN KEY ("check_order_item_id") REFERENCES "app_db"."check_order_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "safety_audit_events_user_id_idx" ON "app_db"."safety_audit_events" USING btree ("user_id");--> statement-breakpoint

-- Backfill where existing check types apply, from their names. Admins can
-- correct any of these under Document types.
UPDATE "app_db"."kyc_document_types" SET "country_code" = 'CA', "province_code" = 'QC'
	WHERE "name" ~* 'soquij|quebec court' OR "credibled_check_type_value" = 'request_soquij';--> statement-breakpoint
UPDATE "app_db"."kyc_document_types" SET "country_code" = 'US'
	WHERE "country_code" IS NULL AND "name" ~* '\m(usa|u\.s\.a?\.?|united states|american)\M';--> statement-breakpoint
UPDATE "app_db"."kyc_document_types" SET "country_code" = 'GB'
	WHERE "country_code" IS NULL AND "name" ~* '\m(uk|united kingdom|britain|british|england)\M';--> statement-breakpoint
UPDATE "app_db"."kyc_document_types" SET "country_code" = 'CH'
	WHERE "country_code" IS NULL AND "name" ~* 'switzerland|swiss';--> statement-breakpoint
UPDATE "app_db"."kyc_document_types" SET "country_code" = 'NZ'
	WHERE "country_code" IS NULL AND "name" ~* '\m(nz|new zealand)\M';--> statement-breakpoint
UPDATE "app_db"."kyc_document_types" SET "country_code" = 'AU'
	WHERE "country_code" IS NULL AND "name" ~* 'australia';--> statement-breakpoint
UPDATE "app_db"."kyc_document_types" SET "country_code" = '*'
	WHERE "country_code" IS NULL AND ("name" ~* 'international' OR "credibled_check_type_value" = 'request_international_criminal_record_check');--> statement-breakpoint
UPDATE "app_db"."kyc_document_types" SET "country_code" = 'CA'
	WHERE "country_code" IS NULL AND "name" ~* 'canad';

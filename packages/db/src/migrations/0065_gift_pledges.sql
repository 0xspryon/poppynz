-- "Gift Now, Pay When Booked" (Kay, 2026-12-11): someone pledges an amount
-- towards a loved one's help. No money is held or owed: a pledge is a promise,
-- and it shows which neighbourhoods need helpers.
CREATE TABLE "app_db"."gift_pledges" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"giver_token" uuid NOT NULL,
	"recipient_token" uuid NOT NULL,
	"giver_name" text NOT NULL,
	"giver_email" text NOT NULL,
	"recipient_name" text NOT NULL,
	"recipient_email" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"occasion" text NOT NULL,
	"design" text NOT NULL,
	"message" text,
	"deliver_on" date,
	"language" text DEFAULT 'en' NOT NULL,
	"confirmed_at" timestamp,
	"delivered_at" timestamp,
	"postal_code" text,
	"needs" text[],
	"needs_note" text,
	"needs_shared_at" timestamp,
	"status" text DEFAULT 'open' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "gift_pledges_amount_check" CHECK ("app_db"."gift_pledges"."amount_cents" between 2500 and 100000),
	CONSTRAINT "gift_pledges_status_check" CHECK ("app_db"."gift_pledges"."status" in ('open', 'helper_found', 'closed'))
);--> statement-breakpoint
CREATE UNIQUE INDEX "gift_pledges_giver_token_uidx" ON "app_db"."gift_pledges" USING btree ("giver_token");--> statement-breakpoint
CREATE UNIQUE INDEX "gift_pledges_recipient_token_uidx" ON "app_db"."gift_pledges" USING btree ("recipient_token");--> statement-breakpoint
CREATE INDEX "gift_pledges_undelivered_idx" ON "app_db"."gift_pledges" USING btree ("confirmed_at") WHERE "app_db"."gift_pledges"."delivered_at" is null and "app_db"."gift_pledges"."deleted_at" is null;

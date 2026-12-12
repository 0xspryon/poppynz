-- Gift pledges: a certificate email that keeps failing is given up on after a
-- set number of tries instead of being retried for ever. `delivery_failed_at`
-- marks it for the admins.
ALTER TABLE "app_db"."gift_pledges" ADD COLUMN "delivery_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "app_db"."gift_pledges" ADD COLUMN "delivery_failed_at" timestamp;--> statement-breakpoint
-- The gift form's rate limits count recent pledges.
CREATE INDEX "gift_pledges_created_idx" ON "app_db"."gift_pledges" USING btree ("created_at");--> statement-breakpoint
-- Daycare waitlist: a repeat sign-up no longer touches the stored entry, so
-- the form's rate limits count submissions here, one row each. Only the
-- SHA-256 of the email is kept.
CREATE TABLE "app_db"."daycare_waitlist_submissions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"email_hash" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE INDEX "daycare_waitlist_submissions_created_idx" ON "app_db"."daycare_waitlist_submissions" USING btree ("created_at");

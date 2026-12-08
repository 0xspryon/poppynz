-- Onboarding reminder mails (day 1/3/7) and document accepted / re-upload mails.

CREATE TABLE "app_db"."onboarding_reminders" (
	"user_id" text PRIMARY KEY NOT NULL,
	"last_active_at" timestamp NOT NULL,
	"reminders_sent" integer DEFAULT 0 NOT NULL,
	"last_reminder_at" timestamp,
	"ready_sent_at" timestamp,
	"unsubscribed_at" timestamp,
	"bounced_at" timestamp,
	"unsubscribe_token" uuid DEFAULT gen_random_uuid() NOT NULL,
	CONSTRAINT "onboarding_reminders_unsubscribe_token_unique" UNIQUE("unsubscribe_token")
);--> statement-breakpoint
ALTER TABLE "app_db"."onboarding_reminders" ADD CONSTRAINT "onboarding_reminders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint

ALTER TABLE "app_db"."kyc_documents" ADD COLUMN "reason_code" text;--> statement-breakpoint
ALTER TABLE "app_db"."kyc_documents" ADD COLUMN "decision_notified_at" timestamp;--> statement-breakpoint
ALTER TABLE "app_db"."safety_verifications" ADD COLUMN "decision_reason_code" text;--> statement-breakpoint
ALTER TABLE "app_db"."safety_verifications" ADD COLUMN "decision_notified_at" timestamp;--> statement-breakpoint

-- Documents accepted before this shipped are not news: never mail about them.
UPDATE "app_db"."kyc_documents" SET "decision_notified_at" = now() WHERE "status" = 'approved';--> statement-breakpoint
UPDATE "app_db"."safety_verifications" SET "decision_notified_at" = now() WHERE "status" = 'verified';

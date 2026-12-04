-- An admin's record that they met a helper applicant on a video call (the
-- onboarding interview), which vets a helper in place of vouches. Undoing it
-- sets deleted_at; at most one live row per applicant.
CREATE TABLE "app_db"."applicant_interviews" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"applicant_user_id" text NOT NULL,
	"confirmed_by_user_id" text,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	"deleted_by_user_id" text
);--> statement-breakpoint
ALTER TABLE "app_db"."applicant_interviews" ADD CONSTRAINT "applicant_interviews_applicant_user_id_user_id_fk" FOREIGN KEY ("applicant_user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."applicant_interviews" ADD CONSTRAINT "applicant_interviews_confirmed_by_user_id_user_id_fk" FOREIGN KEY ("confirmed_by_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."applicant_interviews" ADD CONSTRAINT "applicant_interviews_deleted_by_user_id_user_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "applicant_interviews_live_uidx" ON "app_db"."applicant_interviews" USING btree ("applicant_user_id") WHERE "app_db"."applicant_interviews"."deleted_at" IS NULL;

CREATE TABLE "app_db"."onboarding_outreach" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" text NOT NULL,
	"admin_user_id" text,
	"kind" text NOT NULL,
	"method" text,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "onboarding_outreach_kind_check" CHECK ("kind" in ('reminder_email', 'logged')),
	CONSTRAINT "onboarding_outreach_method_check" CHECK ("method" is null or "method" in ('phone', 'text', 'email', 'other'))
);
--> statement-breakpoint
ALTER TABLE "app_db"."onboarding_outreach" ADD CONSTRAINT "onboarding_outreach_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "app_db"."onboarding_outreach" ADD CONSTRAINT "onboarding_outreach_admin_user_id_user_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "onboarding_outreach_user_id_idx" ON "app_db"."onboarding_outreach" USING btree ("user_id","created_at");

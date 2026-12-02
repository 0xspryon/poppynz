-- Settings admins change on the fly (UAT: the Credibled administration fee).
-- A missing row means the configured default applies; every change is
-- audited in billing_audit_events (entity `platform_setting`).
CREATE TABLE "app_db"."platform_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "app_db"."platform_settings" ADD CONSTRAINT "platform_settings_updated_by_user_id_user_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;

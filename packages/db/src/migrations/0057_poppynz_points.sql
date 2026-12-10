-- Poppynz Points: a ledger of earned and spent points, and reward requests (Kay, 2026-12-10).

CREATE TABLE "app_db"."points_ledger" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" text NOT NULL,
	"points" integer NOT NULL,
	"kind" text NOT NULL,
	"source_key" text NOT NULL,
	"note" text,
	"created_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "points_ledger_points_nonzero" CHECK ("app_db"."points_ledger"."points" <> 0)
);--> statement-breakpoint
CREATE TABLE "app_db"."points_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" text NOT NULL,
	"reward_key" text NOT NULL,
	"points" integer NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"note" text,
	"handled_by_user_id" text,
	"handled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "points_redemptions_points_positive" CHECK ("app_db"."points_redemptions"."points" > 0),
	CONSTRAINT "points_redemptions_status_check" CHECK ("app_db"."points_redemptions"."status" in ('requested', 'fulfilled', 'cancelled'))
);--> statement-breakpoint
ALTER TABLE "app_db"."points_ledger" ADD CONSTRAINT "points_ledger_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."points_ledger" ADD CONSTRAINT "points_ledger_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."points_redemptions" ADD CONSTRAINT "points_redemptions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."points_redemptions" ADD CONSTRAINT "points_redemptions_handled_by_user_id_user_id_fk" FOREIGN KEY ("handled_by_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "points_ledger_source_key_uidx" ON "app_db"."points_ledger" USING btree ("source_key");--> statement-breakpoint
CREATE INDEX "points_ledger_user_id_idx" ON "app_db"."points_ledger" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "points_redemptions_user_id_idx" ON "app_db"."points_redemptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "points_redemptions_status_idx" ON "app_db"."points_redemptions" USING btree ("status");

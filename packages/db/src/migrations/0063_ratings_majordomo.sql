-- Session ratings and Majordomo (Kay, 2026-12-11).
CREATE TABLE "app_db"."session_ratings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"session_id" uuid NOT NULL,
	"rater_user_id" text NOT NULL,
	"helper_user_id" text NOT NULL,
	"thumbs" text NOT NULL,
	"compliments" text[] DEFAULT '{}'::text[] NOT NULL,
	"reason" text,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "session_ratings_session_id_unique" UNIQUE("session_id"),
	CONSTRAINT "session_ratings_thumbs_check" CHECK ("app_db"."session_ratings"."thumbs" in ('up', 'down')),
	CONSTRAINT "session_ratings_reason_check" CHECK (("app_db"."session_ratings"."thumbs" = 'down') = ("app_db"."session_ratings"."reason" is not null))
);--> statement-breakpoint
CREATE TABLE "app_db"."majordomos" (
	"user_id" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"paused_reason" text,
	"applied_at" timestamp,
	"approved_at" timestamp,
	"approved_by_user_id" text,
	"status_changed_at" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "majordomos_status_check" CHECK ("app_db"."majordomos"."status" in ('applied', 'declined', 'active', 'paused', 'revoked')),
	CONSTRAINT "majordomos_paused_reason_check" CHECK (("app_db"."majordomos"."status" = 'paused') = ("app_db"."majordomos"."paused_reason" is not null))
);--> statement-breakpoint
ALTER TABLE "app_db"."session_ratings" ADD CONSTRAINT "session_ratings_session_id_contract_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "app_db"."contract_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."session_ratings" ADD CONSTRAINT "session_ratings_rater_user_id_user_id_fk" FOREIGN KEY ("rater_user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."session_ratings" ADD CONSTRAINT "session_ratings_helper_user_id_user_id_fk" FOREIGN KEY ("helper_user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."majordomos" ADD CONSTRAINT "majordomos_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."majordomos" ADD CONSTRAINT "majordomos_approved_by_user_id_user_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "session_ratings_helper_created_idx" ON "app_db"."session_ratings" USING btree ("helper_user_id","created_at");

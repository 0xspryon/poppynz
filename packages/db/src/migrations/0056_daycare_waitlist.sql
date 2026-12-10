-- Daycare waitlist sign-ups from the public landing page (Kay, 2026-12-10).

CREATE TABLE "app_db"."daycare_waitlist" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"postal_code" text NOT NULL,
	"children" integer,
	"child_ages" text,
	"start_when" text,
	"daycare_name" text,
	"spots" integer,
	"ages_accepted" text,
	"notes" text,
	"language" text DEFAULT 'en' NOT NULL,
	"consented_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);--> statement-breakpoint
CREATE UNIQUE INDEX "daycare_waitlist_kind_email_live" ON "app_db"."daycare_waitlist" USING btree ("kind","email") WHERE "app_db"."daycare_waitlist"."deleted_at" IS NULL;

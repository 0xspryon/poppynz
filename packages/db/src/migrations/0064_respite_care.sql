-- Respite care (Kay, 2026-12-11): reduced fees by service type, frozen per
-- contract and carried by every visit; private visit notes; verified claims.
-- Everything booked before this is standard care at its contract's rates.
ALTER TABLE "app_db"."service_catalogue" ADD COLUMN "service_type" text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE "app_db"."service_catalogue" ADD CONSTRAINT "service_catalogue_service_type_check" CHECK ("app_db"."service_catalogue"."service_type" in ('standard', 'respite'));--> statement-breakpoint
ALTER TABLE "app_db"."contract_sessions" ADD COLUMN "service_type" text DEFAULT 'standard' NOT NULL;--> statement-breakpoint
ALTER TABLE "app_db"."contract_sessions" ADD CONSTRAINT "contract_sessions_service_type_check" CHECK ("app_db"."contract_sessions"."service_type" in ('standard', 'respite'));--> statement-breakpoint
ALTER TABLE "app_db"."contract_billing" ADD COLUMN "respite_family_fee_bps" integer DEFAULT 250 NOT NULL;--> statement-breakpoint
ALTER TABLE "app_db"."contract_billing" ADD COLUMN "respite_provider_commission_bps" integer DEFAULT 1000 NOT NULL;--> statement-breakpoint
CREATE TABLE "app_db"."contract_care_notes" (
	"contract_id" uuid PRIMARY KEY NOT NULL,
	"communication" text DEFAULT '' NOT NULL,
	"transitions" text DEFAULT '' NOT NULL,
	"settling" text DEFAULT '' NOT NULL,
	"other" text DEFAULT '' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "app_db"."respite_credentials" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"user_id" text NOT NULL,
	"claim" text NOT NULL,
	"note" text,
	"verified_by_user_id" text,
	"verified_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp,
	CONSTRAINT "respite_credentials_claim_check" CHECK ("app_db"."respite_credentials"."claim" in ('cyc_diploma', 'dsw_diploma', 'autism_adhd_training', 'experience_reference'))
);--> statement-breakpoint
ALTER TABLE "app_db"."contract_care_notes" ADD CONSTRAINT "contract_care_notes_contract_id_contracts_id_fk" FOREIGN KEY ("contract_id") REFERENCES "app_db"."contracts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."respite_credentials" ADD CONSTRAINT "respite_credentials_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app_db"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_db"."respite_credentials" ADD CONSTRAINT "respite_credentials_verified_by_user_id_user_id_fk" FOREIGN KEY ("verified_by_user_id") REFERENCES "app_db"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "respite_credentials_live_claim_uidx" ON "app_db"."respite_credentials" USING btree ("user_id","claim") WHERE "app_db"."respite_credentials"."deleted_at" is null;

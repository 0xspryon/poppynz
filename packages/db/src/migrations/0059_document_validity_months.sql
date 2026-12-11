ALTER TABLE "app_db"."kyc_document_types" ADD COLUMN "validity_months" integer;--> statement-breakpoint
ALTER TABLE "app_db"."kyc_document_types" ADD CONSTRAINT "kyc_document_types_validity_months_check" CHECK ("app_db"."kyc_document_types"."validity_months" is null or "app_db"."kyc_document_types"."validity_months" between 1 and 120);--> statement-breakpoint
-- First Aid certificates (Red Cross, St John Ambulance) last 3 years from the issue date.
UPDATE "app_db"."kyc_document_types" SET "validity_months" = 36 WHERE "name" = 'First Aid Certification' AND "deleted_at" IS NULL;

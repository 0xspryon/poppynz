-- Kay, 2026-12-11: everyone needs a valid enhanced criminal record check
-- (ordered through Credibled or uploaded and approved). Families already
-- had it as required; now helpers do too. The Vulnerable Sector Check stays
-- optional for everyone.
UPDATE "app_db"."kyc_document_types" SET "is_optional" = false WHERE "applies_to_role" = 'service-provider' AND "credibled_check_type_value" = 'request_enhanced_criminal_record_check' AND "deleted_at" IS NULL;

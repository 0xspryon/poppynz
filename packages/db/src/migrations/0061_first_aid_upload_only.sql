-- Credibled doesn't check First Aid certificates: helpers upload them (Kay, 2026-12-11).
UPDATE "app_db"."kyc_document_types" SET "credibled_check_type_value" = NULL, "credibled_cost_cents" = NULL WHERE "name" = 'First Aid Certification' AND "deleted_at" IS NULL;

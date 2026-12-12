-- Majordomo review fixes (2026-12-12). A signed agreement records the helper's
-- commission its text states, so the helper's copy and the contract's billing
-- use the figure the family signed even if the helper's Majordomo title
-- changed in between. Null on earlier signatures.
ALTER TABLE "app_db"."contract_agreement_signatures" ADD COLUMN "provider_commission_bps" integer;

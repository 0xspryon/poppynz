-- A helper invite can carry the inviter's offer to vouch (Kay, 2026-12-10).
ALTER TABLE "app_db"."referral" ADD COLUMN "vouch_relationship" text;--> statement-breakpoint
CREATE INDEX "referral_referred_user_id_idx" ON "app_db"."referral" USING btree ("referred_user_id");

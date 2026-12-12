-- An admin's reminder to someone with no reminder row must not start the
-- automatic reminders: the row it makes is marked, and the daily run skips it
-- until the person uses the app themselves.
ALTER TABLE "app_db"."onboarding_reminders" ADD COLUMN "automatic_off_at" timestamp;--> statement-breakpoint

-- Families from before the reminders were never meant to get them (0055 added
-- helpers only). Looking one up on the admin onboarding page made them a row
-- dated at their sign-up, which enrolled them. Those rows: a family, last
-- active exactly at sign-up, nothing sent yet, and an admin reached out.
UPDATE "app_db"."onboarding_reminders" r SET "automatic_off_at" = now()
FROM "app_db"."user" u
WHERE u."id" = r."user_id"
	AND u."role" = 'family'
	AND r."last_active_at" = u."created_at"
	AND r."reminders_sent" = 0
	AND EXISTS (SELECT 1 FROM "app_db"."onboarding_outreach" o WHERE o."user_id" = r."user_id");--> statement-breakpoint

-- 0061 made First Aid upload-only, but lines already in unpaid Credibled
-- baskets could still be paid for. Take checks Credibled no longer does out
-- of draft orders; an order left empty is an ordinary empty basket.
DELETE FROM "app_db"."check_order_items" i
USING "app_db"."check_orders" o, "app_db"."kyc_document_types" t
WHERE o."id" = i."order_id"
	AND t."id" = i."document_type_id"
	AND o."status" = 'draft'
	AND t."credibled_check_type_value" IS NULL;

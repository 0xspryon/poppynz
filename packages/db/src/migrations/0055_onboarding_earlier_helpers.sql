-- Helpers who signed up before the onboarding reminders shipped get them too
-- (Kay, 2026-12-08). Families do not. Who is actually mailed is still decided
-- when sending: nobody who submitted, was approved, is banned or unsubscribed.
INSERT INTO "app_db"."onboarding_reminders" ("user_id", "last_active_at")
SELECT u."id", coalesce(
	(SELECT max(s."updated_at") FROM "app_db"."session" s WHERE s."user_id" = u."id" AND s."impersonated_by" IS NULL),
	u."created_at"
)
FROM "app_db"."user" u
WHERE u."role" = 'service-provider'
ON CONFLICT ("user_id") DO NOTHING;

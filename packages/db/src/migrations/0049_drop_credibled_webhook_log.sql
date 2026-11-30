-- The staging-only capture of raw Credibled webhook deliveries (0018) is
-- retired: the webhook enforces signatures again and no longer logs requests.
-- Its rows carry applicant PII, so the table goes rather than lingers.
DROP TABLE IF EXISTS "app_db"."credibled_webhook_log";

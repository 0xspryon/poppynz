-- Hugs follow the paid time: an award for paid care keeps the minutes it was
-- given for, so the daily sweep can take back (or give back) the right share
-- when the session is later cancelled, reduced, refunded or charged back,
-- at the rate of the award and not today's.
ALTER TABLE "app_db"."points_ledger" ADD COLUMN "minutes" integer;--> statement-breakpoint
-- Awards made before this were for the whole scheduled session.
UPDATE "app_db"."points_ledger" pl
   SET "minutes" = cs."elapsed_minutes"
  FROM "app_db"."contract_sessions" cs
 WHERE pl."kind" = 'paid_hours'
   AND cs."id"::text = split_part(pl."source_key", ':', 2)
   AND pl."source_key" = 'hours:' || cs."id"::text || ':' || pl."user_id";

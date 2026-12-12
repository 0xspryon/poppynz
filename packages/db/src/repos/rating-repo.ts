import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import { SqlClient } from '@effect/sql';
import type { SqlError } from '@effect/sql/SqlError';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { contract, contractSession, sessionRating } from '../schema';

export type SessionRatingRow = typeof sessionRating.$inferSelect;

/** A completed session the family can rate. */
export type RateableSession = {
  sessionId: string;
  contractId: string;
  helperUserId: string;
  endsAt: Date;
};

/** A completed session the family hasn't rated yet, for the prompt. */
export type PendingRating = RateableSession & {
  startsAt: Date;
  helperFirstName: string | null;
  helperName: string;
};

export type RatingInput = {
  sessionId: string;
  raterUserId: string;
  helperUserId: string;
  thumbs: 'up' | 'down';
  compliments: ReadonlyArray<string>;
  reason: string | null;
  note: string | null;
};

/** A thumbs down as the Poppynz team reviews it: why, the family's note and
 * whether it still counts. Never for the rated helper. */
export type HelperThumbsDown = {
  ratingId: string;
  sessionId: string;
  reason: string | null;
  note: string | null;
  ratedAt: Date;
  sessionStartsAt: Date;
  familyName: string;
  /** False once the visit was cancelled, is in dispute or was decided as not given. */
  counted: boolean;
};

/**
 * On a resolution `sr`: it cancels the session or holds it (an open report
 * or a dispute), read the way billing reads one (`outcomeOfKind` in
 * @repo/billing session-money). Reduced hours with time worked and a
 * decision of "as scheduled" leave the visit standing. Billing also moves
 * such a session off `completed`; this covers the time before it has.
 */
export const resolutionOverturnsSql = `(
       sr.status = 'contested'
       or (sr.status = 'proposed' and sr.kind <> 'day_off_agreed')
       or (sr.status = 'confirmed'
           and (sr.kind <> 'family_reduced_hours' or coalesce(sr.minutes_worked, 0) = 0))
       or (sr.status = 'decided'
           and (sr.decision is null
                or sr.decision not in ('family_reduced_hours', 'as_scheduled')
                or (sr.decision = 'family_reduced_hours'
                    and coalesce(sr.decision_minutes_worked, sr.minutes_worked, 0) = 0))))`;

/** Whether the session with this id (an SQL expression) was cancelled or is
 * held. A rating of such a visit doesn't count and can't be given. */
export const sessionOverturnedSql = (sessionId: string) => `exists (
       select 1 from app_db.session_resolutions sr
        where sr.session_id = ${sessionId} and ${resolutionOverturnsSql})`;

export class RatingRepo extends Context.Tag('@repo/db/RatingRepo')<
  RatingRepo,
  {
    /** The session if it is completed, not cancelled or in dispute since, and
     * on a contract where this user is the family. */
    findRateableSession: (
      sessionId: string,
      familyUserId: string
    ) => Effect.Effect<RateableSession | null, SqlError>;
    /** One rating per session; rating again replaces it. */
    upsert: (input: RatingInput) => Effect.Effect<SessionRatingRow, SqlError>;
    /** The helper's most recent ratings that count, newest first: a rating
     * of a visit cancelled or disputed afterwards is left out. */
    recentForHelper: (
      helperUserId: string,
      limit: number
    ) => Effect.Effect<Array<Pick<SessionRatingRow, 'thumbs' | 'compliments'>>, SqlError>;
    /** Completed sessions (not cancelled or in dispute since) this family
     * hasn't rated, ending on or after `since`. */
    listPendingForFamily: (
      familyUserId: string,
      since: Date
    ) => Effect.Effect<Array<PendingRating>, SqlError>;
    /** The family's own ratings for these sessions (to show what they chose). */
    listForSessions: (
      sessionIds: ReadonlyArray<string>
    ) => Effect.Effect<Array<SessionRatingRow>, SqlError>;
    /** The helper's thumbs down with reason and note, newest first (admins). */
    listDownForHelper: (
      helperUserId: string,
      limit: number
    ) => Effect.Effect<Array<HelperThumbsDown>, SqlError>;
  }
>() {}

export const listPendingRatingsSql = `
  select s.id as session_id, s.contract_id, c.provider_user_id as helper_user_id,
         s.starts_at, s.ends_at, p.first_name as helper_first_name, u.name as helper_name
    from app_db.contract_sessions s
    join app_db.contracts c on c.id = s.contract_id
    join app_db."user" u on u.id = c.provider_user_id
    left join app_db.user_profile p on p.user_id = c.provider_user_id
   where c.family_user_id = $1
     and s.status = 'completed'
     and s.ends_at >= ($2::timestamptz at time zone 'UTC')
     and not exists (select 1 from app_db.session_ratings r where r.session_id = s.id)
     and not ${sessionOverturnedSql('s.id')}
   order by s.ends_at desc
   limit 20`;

/** $1 helper id, $2 limit. */
export const listThumbsDownSql = `
  select r.id as rating_id, r.session_id, r.reason, r.note, r.created_at as rated_at,
         s.starts_at as session_starts_at, u.name as family_name,
         (s.status = 'completed' and not ${sessionOverturnedSql('s.id')}) as counted
    from app_db.session_ratings r
    join app_db.contract_sessions s on s.id = r.session_id
    join app_db."user" u on u.id = r.rater_user_id
   where r.helper_user_id = $1 and r.thumbs = 'down'
   order by r.created_at desc
   limit $2`;

export const RatingRepoLive = Layer.effect(
  RatingRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;

    // The same rule as sessionOverturnedSql, on the query builder's session.
    const notOverturned = sql`not exists (
      select 1 from app_db.session_resolutions sr
       where sr.session_id = ${contractSession.id} and ${sql.raw(resolutionOverturnsSql)})`;

    return {
      findRateableSession: (sessionId, familyUserId) =>
        db
          .select({
            sessionId: contractSession.id,
            contractId: contractSession.contractId,
            helperUserId: contract.providerUserId,
            endsAt: contractSession.endsAt
          })
          .from(contractSession)
          .innerJoin(contract, eq(contract.id, contractSession.contractId))
          .where(
            and(
              eq(contractSession.id, sessionId),
              eq(contract.familyUserId, familyUserId),
              eq(contractSession.status, 'completed'),
              notOverturned
            )
          )
          .limit(1)
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      upsert: (input) =>
        db
          .insert(sessionRating)
          .values({
            sessionId: input.sessionId,
            raterUserId: input.raterUserId,
            helperUserId: input.helperUserId,
            thumbs: input.thumbs,
            compliments: [...input.compliments],
            reason: input.reason,
            note: input.note
          })
          .onConflictDoUpdate({
            target: sessionRating.sessionId,
            set: {
              thumbs: input.thumbs,
              compliments: [...input.compliments],
              reason: input.reason,
              note: input.note,
              updatedAt: new Date()
            }
          })
          .returning()
          .pipe(Effect.map((rows) => rows[0]!)),
      recentForHelper: (helperUserId, limit) =>
        db
          .select({ thumbs: sessionRating.thumbs, compliments: sessionRating.compliments })
          .from(sessionRating)
          .innerJoin(contractSession, eq(contractSession.id, sessionRating.sessionId))
          .where(
            and(
              eq(sessionRating.helperUserId, helperUserId),
              eq(contractSession.status, 'completed'),
              notOverturned
            )
          )
          .orderBy(desc(sessionRating.createdAt))
          .limit(limit),
      listPendingForFamily: (familyUserId, since) =>
        sqlClient
          .unsafe<{
            session_id: string;
            contract_id: string;
            helper_user_id: string;
            starts_at: Date;
            ends_at: Date;
            helper_first_name: string | null;
            helper_name: string;
          }>(listPendingRatingsSql, [familyUserId, since.toISOString()])
          .pipe(
            Effect.map((rows) =>
              rows.map((row) => ({
                sessionId: row.session_id,
                contractId: row.contract_id,
                helperUserId: row.helper_user_id,
                startsAt: new Date(row.starts_at),
                endsAt: new Date(row.ends_at),
                helperFirstName: row.helper_first_name,
                helperName: row.helper_name
              }))
            )
          ),
      listForSessions: (sessionIds) =>
        sessionIds.length === 0
          ? Effect.succeed([])
          : db
              .select()
              .from(sessionRating)
              .where(inArray(sessionRating.sessionId, [...sessionIds])),
      listDownForHelper: (helperUserId, limit) =>
        sqlClient
          .unsafe<{
            rating_id: string;
            session_id: string;
            reason: string | null;
            note: string | null;
            rated_at: Date;
            session_starts_at: Date;
            family_name: string;
            counted: boolean;
          }>(listThumbsDownSql, [helperUserId, limit])
          .pipe(
            Effect.map((rows) =>
              rows.map((row) => ({
                ratingId: row.rating_id,
                sessionId: row.session_id,
                reason: row.reason,
                note: row.note,
                ratedAt: new Date(row.rated_at),
                sessionStartsAt: new Date(row.session_starts_at),
                familyName: row.family_name,
                counted: Boolean(row.counted)
              }))
            )
          )
    };
  })
);

export const RatingRepoDefault = RatingRepoLive.pipe(Layer.provide(DrizzleLive));

export const makeRatingRepoTest = (implementation: Partial<Context.Tag.Service<RatingRepo>>) =>
  Layer.succeed(RatingRepo, {
    findRateableSession: () => Effect.succeed(null),
    upsert: () => Effect.die('upsert not stubbed'),
    recentForHelper: () => Effect.succeed([]),
    listPendingForFamily: () => Effect.succeed([]),
    listForSessions: () => Effect.succeed([]),
    listDownForHelper: () => Effect.succeed([]),
    ...implementation
  });

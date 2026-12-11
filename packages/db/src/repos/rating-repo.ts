import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import { SqlClient } from '@effect/sql';
import type { SqlError } from '@effect/sql/SqlError';
import { and, desc, eq, inArray } from 'drizzle-orm';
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

export class RatingRepo extends Context.Tag('@repo/db/RatingRepo')<
  RatingRepo,
  {
    /** The session if it is completed and on a contract where this user is the family. */
    findRateableSession: (
      sessionId: string,
      familyUserId: string
    ) => Effect.Effect<RateableSession | null, SqlError>;
    /** One rating per session; rating again replaces it. */
    upsert: (input: RatingInput) => Effect.Effect<SessionRatingRow, SqlError>;
    /** The helper's most recent ratings, newest first. */
    recentForHelper: (
      helperUserId: string,
      limit: number
    ) => Effect.Effect<Array<Pick<SessionRatingRow, 'thumbs' | 'compliments'>>, SqlError>;
    /** Completed sessions this family hasn't rated, ending on or after `since`. */
    listPendingForFamily: (
      familyUserId: string,
      since: Date
    ) => Effect.Effect<Array<PendingRating>, SqlError>;
    /** The family's own ratings for these sessions (to show what they chose). */
    listForSessions: (
      sessionIds: ReadonlyArray<string>
    ) => Effect.Effect<Array<SessionRatingRow>, SqlError>;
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
   order by s.ends_at desc
   limit 20`;

export const RatingRepoLive = Layer.effect(
  RatingRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;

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
              eq(contractSession.status, 'completed')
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
          .where(eq(sessionRating.helperUserId, helperUserId))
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
              .where(inArray(sessionRating.sessionId, [...sessionIds]))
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
    ...implementation
  });

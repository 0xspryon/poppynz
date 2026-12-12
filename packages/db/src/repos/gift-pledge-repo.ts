import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import { SqlClient } from '@effect/sql';
import type { SqlError } from '@effect/sql/SqlError';
import { and, desc, eq, gte, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { giftPledge, type GiftPledgeStatus } from '../schema';

export type GiftPledge = typeof giftPledge.$inferSelect;
export type GiftPledgeInput = Pick<
  GiftPledge,
  | 'giverToken'
  | 'recipientToken'
  | 'giverName'
  | 'giverEmail'
  | 'recipientName'
  | 'recipientEmail'
  | 'amountCents'
  | 'occasion'
  | 'design'
  | 'message'
  | 'deliverOn'
  | 'language'
>;
export type GiftNeedsInput = { postalCode: string; needs: Array<string>; needsNote: string | null };

/**
 * The rate limits of a public form: at most `max` submissions at or after
 * `since`, for one email address and for the whole site.
 */
export type SubmissionLimits = {
  email: { max: number; since: Date };
  site: { max: number; since: Date };
};
/** Which limit refused a submission. */
export type SubmissionLimit = keyof SubmissionLimits;

export type GiftCreateResult =
  | { limited: null; gift: GiftPledge }
  | { limited: SubmissionLimit; gift: null };

export class GiftPledgeRepo extends Context.Tag('@repo/db/GiftPledgeRepo')<
  GiftPledgeRepo,
  {
    /**
     * Stores the pledge unless the giver's email or the site is over its
     * limit. Pledges count confirmed or not. Counting and storing happen
     * under one lock, so requests arriving together cannot slip past a limit.
     */
    create: (
      input: GiftPledgeInput,
      at: Date,
      limits: SubmissionLimits
    ) => Effect.Effect<GiftCreateResult, SqlError>;
    /** A live pledge by the giver's link, confirmed or not. */
    findForGiver: (giverToken: string) => Effect.Effect<GiftPledge | null, SqlError>;
    /** The giver's link was used. Confirming again changes nothing. */
    confirm: (giverToken: string, at: Date) => Effect.Effect<GiftPledge | null, SqlError>;
    /** A live, confirmed pledge by the recipient's link. */
    findForRecipient: (recipientToken: string) => Effect.Effect<GiftPledge | null, SqlError>;
    /** The recipient's area and needs, once: null when they were already
     * shared (or the link is unknown), and nothing is changed. */
    shareNeeds: (
      recipientToken: string,
      input: GiftNeedsInput,
      at: Date
    ) => Effect.Effect<GiftPledge | null, SqlError>;
    /** Confirmed, not closed, sent or given up on, and with no date or a date
     * up to `today`. */
    listDue: (today: string) => Effect.Effect<Array<GiftPledge>, SqlError>;
    markDelivered: (id: string, at: Date) => Effect.Effect<void, SqlError>;
    /** Counts a certificate email that failed. True when that was the last of
     * `maxAttempts`: the pledge is then marked failed and no longer due. */
    recordDeliveryFailure: (
      id: string,
      at: Date,
      maxAttempts: number
    ) => Effect.Effect<boolean, SqlError>;
    /** Confirmed pledges for the admin list, newest first. */
    listConfirmed: () => Effect.Effect<Array<GiftPledge>, SqlError>;
    setStatus: (
      id: string,
      status: GiftPledgeStatus,
      at: Date
    ) => Effect.Effect<GiftPledge | null, SqlError>;
  }
>() {}

export const GiftPledgeRepoLive = Layer.effect(
  GiftPledgeRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;
    const live = isNull(giftPledge.deletedAt);
    const forRecipient = (recipientToken: string) =>
      and(eq(giftPledge.recipientToken, recipientToken), isNotNull(giftPledge.confirmedAt), live);
    const countSince = (since: Date, giverEmail?: string) =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(giftPledge)
        .where(
          and(
            gte(giftPledge.createdAt, since),
            giverEmail === undefined ? undefined : eq(giftPledge.giverEmail, giverEmail)
          )
        )
        .pipe(Effect.map((rows) => Number(rows[0]?.count ?? 0)));
    return {
      create: (input, at, limits) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            // One pledge at a time, until this transaction ends: without it
            // two requests could both count before either stores.
            yield* sqlClient`select pg_advisory_xact_lock(hashtextextended('gift_pledges:create', 0))`;
            if ((yield* countSince(limits.email.since, input.giverEmail)) >= limits.email.max) {
              return { limited: 'email' as const, gift: null };
            }
            if ((yield* countSince(limits.site.since)) >= limits.site.max) {
              return { limited: 'site' as const, gift: null };
            }
            const rows = yield* db
              .insert(giftPledge)
              .values({ ...input, createdAt: at, updatedAt: at })
              .returning();
            return { limited: null, gift: rows[0]! };
          })
        ),
      findForGiver: (giverToken) =>
        db
          .select()
          .from(giftPledge)
          .where(and(eq(giftPledge.giverToken, giverToken), live))
          .limit(1)
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      confirm: (giverToken, at) =>
        db
          .update(giftPledge)
          .set({ confirmedAt: sql`coalesce(${giftPledge.confirmedAt}, now())`, updatedAt: at })
          .where(and(eq(giftPledge.giverToken, giverToken), live))
          .returning()
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      findForRecipient: (recipientToken) =>
        db
          .select()
          .from(giftPledge)
          .where(forRecipient(recipientToken))
          .limit(1)
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      shareNeeds: (recipientToken, input, at) =>
        db
          .update(giftPledge)
          .set({ ...input, needsSharedAt: at, updatedAt: at })
          .where(and(forRecipient(recipientToken), isNull(giftPledge.needsSharedAt)))
          .returning()
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      listDue: (today) =>
        db
          .select()
          .from(giftPledge)
          .where(
            and(
              isNotNull(giftPledge.confirmedAt),
              isNull(giftPledge.deliveredAt),
              isNull(giftPledge.deliveryFailedAt),
              ne(giftPledge.status, 'closed'),
              or(isNull(giftPledge.deliverOn), lte(giftPledge.deliverOn, today)),
              live
            )
          ),
      markDelivered: (id, at) =>
        db
          .update(giftPledge)
          .set({ deliveredAt: at, updatedAt: at })
          .where(and(eq(giftPledge.id, id), isNull(giftPledge.deliveredAt)))
          .pipe(Effect.asVoid),
      recordDeliveryFailure: (id, at, maxAttempts) =>
        db
          .update(giftPledge)
          .set({
            deliveryAttempts: sql`${giftPledge.deliveryAttempts} + 1`,
            deliveryFailedAt: sql`case when ${giftPledge.deliveryAttempts} + 1 >= ${maxAttempts} then now() end`,
            updatedAt: at
          })
          .where(and(eq(giftPledge.id, id), isNull(giftPledge.deliveredAt)))
          .returning({ failedAt: giftPledge.deliveryFailedAt })
          .pipe(Effect.map((rows) => (rows[0]?.failedAt ?? null) !== null)),
      listConfirmed: () =>
        db
          .select()
          .from(giftPledge)
          .where(and(isNotNull(giftPledge.confirmedAt), live))
          .orderBy(desc(giftPledge.createdAt)),
      setStatus: (id, status, at) =>
        db
          .update(giftPledge)
          .set({ status, updatedAt: at })
          .where(and(eq(giftPledge.id, id), isNotNull(giftPledge.confirmedAt), live))
          .returning()
          .pipe(Effect.map((rows) => rows[0] ?? null))
    };
  })
);

export const GiftPledgeRepoDefault = GiftPledgeRepoLive.pipe(Layer.provide(DrizzleLive));

export const makeGiftPledgeRepoTest = (
  implementation: Partial<Context.Tag.Service<GiftPledgeRepo>> = {}
) =>
  Layer.succeed(GiftPledgeRepo, {
    create: () => Effect.die('create not stubbed'),
    findForGiver: () => Effect.succeed(null),
    confirm: () => Effect.succeed(null),
    findForRecipient: () => Effect.succeed(null),
    shareNeeds: () => Effect.succeed(null),
    listDue: () => Effect.succeed([]),
    markDelivered: () => Effect.void,
    recordDeliveryFailure: () => Effect.succeed(false),
    listConfirmed: () => Effect.succeed([]),
    setStatus: () => Effect.succeed(null),
    ...implementation
  });

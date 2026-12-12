import * as PgDrizzle from '@effect/sql-drizzle/Pg';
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

export class GiftPledgeRepo extends Context.Tag('@repo/db/GiftPledgeRepo')<
  GiftPledgeRepo,
  {
    create: (input: GiftPledgeInput, at: Date) => Effect.Effect<GiftPledge, SqlError>;
    /** Pledges made at or after `since`, confirmed or not (the spam cap). */
    countSince: (since: Date) => Effect.Effect<number, SqlError>;
    /** The giver's link was used. Confirming again changes nothing. */
    confirm: (giverToken: string, at: Date) => Effect.Effect<GiftPledge | null, SqlError>;
    /** A live, confirmed pledge by the recipient's link. */
    findForRecipient: (recipientToken: string) => Effect.Effect<GiftPledge | null, SqlError>;
    /** The recipient's area and needs; sending again replaces them. */
    shareNeeds: (
      recipientToken: string,
      input: GiftNeedsInput,
      at: Date
    ) => Effect.Effect<GiftPledge | null, SqlError>;
    /** Confirmed, not closed or sent, and with no date or a date up to `today`. */
    listDue: (today: string) => Effect.Effect<Array<GiftPledge>, SqlError>;
    markDelivered: (id: string, at: Date) => Effect.Effect<void, SqlError>;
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
    const live = isNull(giftPledge.deletedAt);
    const forRecipient = (recipientToken: string) =>
      and(eq(giftPledge.recipientToken, recipientToken), isNotNull(giftPledge.confirmedAt), live);
    return {
      create: (input, at) =>
        db
          .insert(giftPledge)
          .values({ ...input, createdAt: at, updatedAt: at })
          .returning()
          .pipe(Effect.map((rows) => rows[0]!)),
      countSince: (since) =>
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(giftPledge)
          .where(gte(giftPledge.createdAt, since))
          .pipe(Effect.map((rows) => Number(rows[0]?.count ?? 0))),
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
          .where(forRecipient(recipientToken))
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
    countSince: () => Effect.succeed(0),
    confirm: () => Effect.succeed(null),
    findForRecipient: () => Effect.succeed(null),
    shareNeeds: () => Effect.succeed(null),
    listDue: () => Effect.succeed([]),
    markDelivered: () => Effect.void,
    listConfirmed: () => Effect.succeed([]),
    setStatus: () => Effect.succeed(null),
    ...implementation
  });

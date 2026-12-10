import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import type { SqlError } from '@effect/sql/SqlError';
import { and, desc, gte, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { daycareWaitlist } from '../schema';

export type DaycareWaitlistKind = 'family' | 'daycare';

/** One sign-up, as the landing page sends it (already validated). */
export type DaycareWaitlistInput = {
  kind: DaycareWaitlistKind;
  name: string;
  email: string;
  phone: string | null;
  postalCode: string;
  children: number | null;
  childAges: string | null;
  startWhen: string | null;
  daycareName: string | null;
  spots: number | null;
  agesAccepted: string | null;
  notes: string | null;
  language: string;
};

export type DaycareWaitlistEntry = DaycareWaitlistInput & {
  id: string;
  consentedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

export class DaycareWaitlistRepo extends Context.Tag('@repo/db/DaycareWaitlistRepo')<
  DaycareWaitlistRepo,
  {
    /** Adds the sign-up, or updates the live one with the same role and email. */
    upsert: (input: DaycareWaitlistInput, at: Date) => Effect.Effect<void, SqlError>;
    /** Every live sign-up, newest first. */
    listLive: () => Effect.Effect<Array<DaycareWaitlistEntry>, SqlError>;
    /** How many sign-ups were added or updated at or after `since` (the spam cap). */
    countSince: (since: Date) => Effect.Effect<number, SqlError>;
  }
>() {}

export const DaycareWaitlistRepoLive = Layer.effect(
  DaycareWaitlistRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    return {
      upsert: (input, at) =>
        db
          .insert(daycareWaitlist)
          .values({ ...input, consentedAt: at, createdAt: at, updatedAt: at })
          .onConflictDoUpdate({
            target: [daycareWaitlist.kind, daycareWaitlist.email],
            targetWhere: sql`${daycareWaitlist.deletedAt} IS NULL`,
            set: { ...input, consentedAt: at, updatedAt: at }
          })
          .pipe(Effect.asVoid),
      countSince: (since) =>
        db
          .select({ count: sql<number>`count(*)::int` })
          .from(daycareWaitlist)
          .where(gte(daycareWaitlist.updatedAt, since))
          .pipe(Effect.map((rows) => Number(rows[0]?.count ?? 0))),
      listLive: () =>
        db
          .select()
          .from(daycareWaitlist)
          .where(and(isNull(daycareWaitlist.deletedAt)))
          .orderBy(desc(daycareWaitlist.createdAt))
          .pipe(
            Effect.map((rows) =>
              rows.map(({ deletedAt: _deleted, kind, ...row }) => ({
                ...row,
                kind: kind === 'daycare' ? ('daycare' as const) : ('family' as const)
              }))
            )
          )
    };
  })
);

export const DaycareWaitlistRepoDefault = DaycareWaitlistRepoLive.pipe(Layer.provide(DrizzleLive));

export const makeDaycareWaitlistRepoTest = (
  implementation: Partial<Context.Tag.Service<DaycareWaitlistRepo>>
) =>
  Layer.succeed(DaycareWaitlistRepo, {
    upsert: () => Effect.void,
    listLive: () => Effect.succeed([]),
    countSince: () => Effect.succeed(0),
    ...implementation
  });

import { createHash } from 'node:crypto';
import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import { SqlClient } from '@effect/sql';
import type { SqlError } from '@effect/sql/SqlError';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { daycareWaitlist, daycareWaitlistSubmission } from '../schema';
import type { SubmissionLimit, SubmissionLimits } from './gift-pledge-repo';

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

export type DaycareWaitlistAddResult =
  | { limited: null; added: boolean }
  | { limited: SubmissionLimit; added: false };

export class DaycareWaitlistRepo extends Context.Tag('@repo/db/DaycareWaitlistRepo')<
  DaycareWaitlistRepo,
  {
    /**
     * Takes one submission unless its email or the site is over its limit
     * (`limited` says which). A submission that is taken counts towards the
     * limits and adds the sign-up, unless that role and email is already on
     * the list: then the first sign-up stands untouched and `added` is false.
     * Counting and storing happen under one lock, so requests arriving
     * together cannot slip past a limit.
     */
    add: (
      input: DaycareWaitlistInput,
      at: Date,
      limits: SubmissionLimits
    ) => Effect.Effect<DaycareWaitlistAddResult, SqlError>;
    /** Every live sign-up, newest first. */
    listLive: () => Effect.Effect<Array<DaycareWaitlistEntry>, SqlError>;
  }
>() {}

export const DaycareWaitlistRepoLive = Layer.effect(
  DaycareWaitlistRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;
    const countSince = (since: Date, emailHash?: string) =>
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(daycareWaitlistSubmission)
        .where(
          and(
            gte(daycareWaitlistSubmission.createdAt, since),
            emailHash === undefined ? undefined : eq(daycareWaitlistSubmission.emailHash, emailHash)
          )
        )
        .pipe(Effect.map((rows) => Number(rows[0]?.count ?? 0)));
    return {
      add: (input, at, limits) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            // One submission at a time, until this transaction ends: without
            // it two requests could both count before either is stored.
            yield* sqlClient`select pg_advisory_xact_lock(hashtextextended('daycare_waitlist:add', 0))`;
            const emailHash = createHash('sha256').update(input.email).digest('hex');
            if ((yield* countSince(limits.email.since, emailHash)) >= limits.email.max) {
              return { limited: 'email' as const, added: false as const };
            }
            if ((yield* countSince(limits.site.since)) >= limits.site.max) {
              return { limited: 'site' as const, added: false as const };
            }
            yield* db.insert(daycareWaitlistSubmission).values({ emailHash, createdAt: at });
            const rows = yield* db
              .insert(daycareWaitlist)
              .values({ ...input, consentedAt: at, createdAt: at, updatedAt: at })
              .onConflictDoNothing({
                target: [daycareWaitlist.kind, daycareWaitlist.email],
                where: sql`${daycareWaitlist.deletedAt} IS NULL`
              })
              .returning({ id: daycareWaitlist.id });
            return { limited: null, added: rows.length > 0 };
          })
        ),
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
    add: () => Effect.succeed({ limited: null, added: true }),
    listLive: () => Effect.succeed([]),
    ...implementation
  });

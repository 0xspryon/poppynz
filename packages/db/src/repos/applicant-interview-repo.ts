import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import type { SqlError } from '@effect/sql/SqlError';
import { and, eq, inArray, isNull, type InferSelectModel } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { applicantInterview } from '../schema';

/**
 * An admin's record that they met a helper applicant on a video call
 * (`applicant_interviews`). Only live rows (`deletedAt IS NULL`) count;
 * undoing one soft-deletes it, so confirming again adds a new row.
 */
export type ApplicantInterview = InferSelectModel<typeof applicantInterview>;

export class ApplicantInterviewRepo extends Context.Tag('@repo/db/ApplicantInterviewRepo')<
  ApplicantInterviewRepo,
  {
    /** The live interview, or null when there is none. */
    findLive: (applicantUserId: string) => Effect.Effect<ApplicantInterview | null, SqlError>;
    /** Live interviews of many applicants at once (the approval queue). */
    listLiveForApplicants: (
      applicantUserIds: ReadonlyArray<string>
    ) => Effect.Effect<Array<ApplicantInterview>, SqlError>;
    /** Idempotent: an applicant with a live interview keeps it unchanged. */
    confirm: (input: {
      applicantUserId: string;
      confirmedByUserId: string;
      note: string | null;
    }) => Effect.Effect<ApplicantInterview, SqlError>;
    /** Soft-deletes the live interview; false when there was none. */
    undo: (input: {
      applicantUserId: string;
      deletedByUserId: string;
    }) => Effect.Effect<boolean, SqlError>;
  }
>() {}

export const ApplicantInterviewRepoLive = Layer.effect(
  ApplicantInterviewRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;

    const findLive = (applicantUserId: string) =>
      db
        .select()
        .from(applicantInterview)
        .where(
          and(
            eq(applicantInterview.applicantUserId, applicantUserId),
            isNull(applicantInterview.deletedAt)
          )
        )
        .pipe(Effect.map((rows) => rows[0] ?? null));

    return {
      findLive,
      listLiveForApplicants: (applicantUserIds) =>
        applicantUserIds.length === 0
          ? Effect.succeed([])
          : db
              .select()
              .from(applicantInterview)
              .where(
                and(
                  inArray(applicantInterview.applicantUserId, [...applicantUserIds]),
                  isNull(applicantInterview.deletedAt)
                )
              ),
      confirm: ({ applicantUserId, confirmedByUserId, note }) =>
        Effect.gen(function* () {
          // The partial unique index makes a racing second insert a no-op.
          const inserted = yield* db
            .insert(applicantInterview)
            .values({ applicantUserId, confirmedByUserId, note })
            .onConflictDoNothing()
            .returning();
          if (inserted[0]) return inserted[0];
          const live = yield* findLive(applicantUserId);
          return live!;
        }),
      undo: ({ applicantUserId, deletedByUserId }) =>
        db
          .update(applicantInterview)
          .set({ deletedAt: new Date(), deletedByUserId })
          .where(
            and(
              eq(applicantInterview.applicantUserId, applicantUserId),
              isNull(applicantInterview.deletedAt)
            )
          )
          .returning({ id: applicantInterview.id })
          .pipe(Effect.map((rows) => rows.length > 0))
    };
  })
);

export const ApplicantInterviewRepoDefault = ApplicantInterviewRepoLive.pipe(
  Layer.provide(DrizzleLive)
);

export const makeApplicantInterviewRepoTest = (
  implementation: Context.Tag.Service<ApplicantInterviewRepo>
) => Layer.succeed(ApplicantInterviewRepo, implementation);

/** An in-memory repo for tests; every row, live or undone, is in `rows`. */
export const makeInMemoryApplicantInterviewRepo = (initial: Array<ApplicantInterview> = []) => {
  const rows = [...initial];
  const live = (applicantUserId: string) =>
    rows.find((row) => row.applicantUserId === applicantUserId && row.deletedAt === null) ?? null;
  return {
    rows,
    layer: makeApplicantInterviewRepoTest({
      findLive: (applicantUserId) => Effect.sync(() => live(applicantUserId)),
      listLiveForApplicants: (ids) =>
        Effect.sync(() => rows.filter((row) => ids.includes(row.applicantUserId) && !row.deletedAt)),
      confirm: ({ applicantUserId, confirmedByUserId, note }) =>
        Effect.sync(() => {
          const existing = live(applicantUserId);
          if (existing) return existing;
          const row: ApplicantInterview = {
            id: crypto.randomUUID(),
            applicantUserId,
            confirmedByUserId,
            note,
            createdAt: new Date(),
            deletedAt: null,
            deletedByUserId: null
          };
          rows.push(row);
          return row;
        }),
      undo: ({ applicantUserId, deletedByUserId }) =>
        Effect.sync(() => {
          const existing = live(applicantUserId);
          if (!existing) return false;
          existing.deletedAt = new Date();
          existing.deletedByUserId = deletedByUserId;
          return true;
        })
    })
  };
};

export const EmptyApplicantInterviewRepoTest = makeApplicantInterviewRepoTest({
  findLive: () => Effect.succeed(null),
  listLiveForApplicants: () => Effect.succeed([]),
  confirm: () => Effect.die('EmptyApplicantInterviewRepoTest.confirm'),
  undo: () => Effect.succeed(false)
});

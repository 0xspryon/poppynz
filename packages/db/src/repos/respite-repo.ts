import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import type { SqlError } from '@effect/sql/SqlError';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { contractCareNotes, respiteCredential, type RespiteVerifiedClaim } from '../schema';

export type CareNotes = typeof contractCareNotes.$inferSelect;
export type CareNotesInput = Pick<CareNotes, 'communication' | 'transitions' | 'settling' | 'other'>;
export type RespiteCredential = typeof respiteCredential.$inferSelect;

export class RespiteRepo extends Context.Tag('@repo/db/RespiteRepo')<
  RespiteRepo,
  {
    /** Private visit notes. Callers must check the viewer is on the contract. */
    findNotes: (contractId: string) => Effect.Effect<CareNotes | null, SqlError>;
    saveNotes: (contractId: string, input: CareNotesInput) => Effect.Effect<CareNotes, SqlError>;
    /** Live verified claims of these helpers. */
    listCredentials: (
      userIds: ReadonlyArray<string>
    ) => Effect.Effect<Array<RespiteCredential>, SqlError>;
    /** Records a claim as verified; already verified is a no-op. */
    verifyClaim: (input: {
      userId: string;
      claim: RespiteVerifiedClaim;
      note: string | null;
      verifiedByUserId: string;
    }) => Effect.Effect<void, SqlError>;
    removeClaim: (userId: string, claim: RespiteVerifiedClaim) => Effect.Effect<void, SqlError>;
  }
>() {}

export const RespiteRepoLive = Layer.effect(
  RespiteRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    return {
      findNotes: (contractId) =>
        db
          .select()
          .from(contractCareNotes)
          .where(eq(contractCareNotes.contractId, contractId))
          .limit(1)
          .pipe(Effect.map((rows) => rows[0] ?? null)),
      saveNotes: (contractId, input) =>
        db
          .insert(contractCareNotes)
          .values({ contractId, ...input })
          .onConflictDoUpdate({
            target: contractCareNotes.contractId,
            set: { ...input, updatedAt: new Date() }
          })
          .returning()
          .pipe(Effect.map((rows) => rows[0]!)),
      listCredentials: (userIds) =>
        userIds.length === 0
          ? Effect.succeed([])
          : db
              .select()
              .from(respiteCredential)
              .where(
                and(inArray(respiteCredential.userId, [...userIds]), isNull(respiteCredential.deletedAt))
              )
              .orderBy(asc(respiteCredential.verifiedAt)),
      verifyClaim: (input) =>
        db.insert(respiteCredential).values(input).onConflictDoNothing().pipe(Effect.asVoid),
      removeClaim: (userId, claim) =>
        db
          .update(respiteCredential)
          .set({ deletedAt: new Date() })
          .where(
            and(
              eq(respiteCredential.userId, userId),
              eq(respiteCredential.claim, claim),
              isNull(respiteCredential.deletedAt)
            )
          )
          .pipe(Effect.asVoid)
    };
  })
);

export const RespiteRepoDefault = RespiteRepoLive.pipe(Layer.provide(DrizzleLive));

export const makeRespiteRepoTest = (implementation: Partial<Context.Tag.Service<RespiteRepo>> = {}) =>
  Layer.succeed(RespiteRepo, {
    findNotes: () => Effect.succeed(null),
    saveNotes: () => Effect.die('saveNotes not stubbed'),
    listCredentials: () => Effect.succeed([]),
    verifyClaim: () => Effect.void,
    removeClaim: () => Effect.void,
    ...implementation
  });

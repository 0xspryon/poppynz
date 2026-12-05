import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import type { SqlError } from '@effect/sql/SqlError';
import { type InferInsertModel, type InferSelectModel } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DrizzleLive } from '../effect-db';
import { safetyAuditEvent } from '../schema';

export type SafetyAuditEvent = InferSelectModel<typeof safetyAuditEvent>;
export type SafetyAuditEventInput = Omit<
  InferInsertModel<typeof safetyAuditEvent>,
  'id' | 'createdAt'
>;

/** Append-only: admin overrides of safety screening are recorded, never edited. */
export class SafetyAuditRepo extends Context.Tag('@repo/db/SafetyAuditRepo')<
  SafetyAuditRepo,
  { record: (input: SafetyAuditEventInput) => Effect.Effect<SafetyAuditEvent, SqlError> }
>() {}

export const SafetyAuditRepoLive = Layer.effect(
  SafetyAuditRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    return {
      record: (input) =>
        db
          .insert(safetyAuditEvent)
          .values(input)
          .returning()
          .pipe(Effect.map((rows) => rows[0]!))
    };
  })
);

export const SafetyAuditRepoDefault = SafetyAuditRepoLive.pipe(Layer.provide(DrizzleLive));

/** Records into the given array, so tests can assert on what was audited. */
export const makeSafetyAuditRepoTest = (recorded: Array<SafetyAuditEventInput> = []) =>
  Layer.succeed(SafetyAuditRepo, {
    record: (input) =>
      Effect.sync(() => {
        recorded.push(input);
        return {
          id: `audit-${recorded.length}`,
          createdAt: new Date(),
          actorUserId: null,
          checkOrderId: null,
          checkOrderItemId: null,
          ...input
        };
      })
  });

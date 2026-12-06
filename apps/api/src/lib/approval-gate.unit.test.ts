import { SqlError } from '@effect/sql/SqlError';
import {
  DBNotFoundError,
  makeApprovalRepoTest,
  makeSafetyVerificationRepoTest,
  type SafetyVerification
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { requireCounterpartApproval } from './approval-gate';

// The other side of a reach-out or contract must hold a live approval AND a
// verdict that is still verified. Approval alone isn't proof: a Credibled
// result that isn't clean (or a rejection) sends the verdict back after the
// approval was granted, and a verdict can lapse before the approval does.

const helper = { id: 'helper-1', role: 'service-provider', banned: false, banExpires: null };

const layer = (options: {
  approved?: boolean;
  verdict?: Partial<SafetyVerification> | null;
  verdictFails?: boolean;
}) =>
  Layer.mergeAll(
    makeApprovalRepoTest({
      findCurrentByUserId: (userId) =>
        (options.approved ?? true)
          ? Effect.succeed({ id: 'approval-1', userId, status: 'approved' } as never)
          : Effect.fail(new DBNotFoundError({ entity: 'approval', value: userId }))
    }),
    makeSafetyVerificationRepoTest({
      findLive: () =>
        options.verdictFails
          ? Effect.fail(new SqlError({ cause: 'connection lost' }))
          : Effect.succeed(
              (options.verdict === undefined
                ? { status: 'verified', expiresOn: '2099-01-01' }
                : options.verdict) as SafetyVerification | null
            ),
      findById: () => Effect.die('unused'),
      listByUser: () => Effect.succeed([]),
      listForReview: () => Effect.succeed([]),
      create: () => Effect.die('unused'),
      update: () => Effect.die('unused'),
      listExpiringForNotification: () => Effect.succeed([]),
      markExpiryNotified: () => Effect.die('unused'),
      listLapsed: () => Effect.succeed([])
    })
  );

const run = (
  counterpart: { id: string; role: string; banned: boolean; banExpires: Date | null },
  options: Parameters<typeof layer>[0]
) =>
  Effect.runPromiseExit(
    requireCounterpartApproval(counterpart).pipe(Effect.provide(layer(options)))
  );

const tagOf = (exit: Exit.Exit<unknown, unknown>) => {
  if (Exit.isSuccess(exit)) return null;
  const failure = Cause.failureOption(exit.cause);
  return Option.isSome(failure) ? (failure.value as { _tag: string })._tag : 'DEFECT';
};

describe('the counterpart gate', () => {
  it('admits an approved counterpart whose verdict is verified and current', async () => {
    expect(tagOf(await run(helper, {}))).toBeNull();
  });

  it('refuses a counterpart without a live approval', async () => {
    expect(tagOf(await run(helper, { approved: false }))).toBe('CounterpartNotApprovedError');
  });

  it('refuses an approved counterpart whose verdict went back to review', async () => {
    const exit = await run(helper, { verdict: { status: 'review_required', expiresOn: null } });
    expect(tagOf(exit)).toBe('CounterpartNotApprovedError');
  });

  it('refuses an approved counterpart with no live verdict (rejected)', async () => {
    expect(tagOf(await run(helper, { verdict: null }))).toBe('CounterpartNotApprovedError');
  });

  it('refuses an approved counterpart whose verdict lapsed before the approval', async () => {
    const exit = await run(helper, { verdict: { status: 'verified', expiresOn: '2020-01-01' } });
    expect(tagOf(exit)).toBe('CounterpartNotApprovedError');
  });

  it('fails closed when the verdict cannot be read', async () => {
    expect(tagOf(await run(helper, { verdictFails: true }))).toBe('ApprovalGateUnavailableError');
  });

  it('refuses a banned counterpart', async () => {
    const banned = { ...helper, banned: true };
    expect(tagOf(await run(banned, {}))).toBe('CounterpartNotApprovedError');
  });
});

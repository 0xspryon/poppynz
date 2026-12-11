import {
  makeApprovalRepoTest,
  makeMajordomoRepoTest,
  makeRatingRepoTest,
  makeSafetyVerificationRepoTest,
  makeUserRepoTest,
  DBNotFoundError,
  type MajordomoDbFacts,
  type MajordomoRow
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import {
  applyMajordomoProgram,
  approveMajordomoProgram,
  declineMajordomoProgram,
  fastTrackProgram,
  myMajordomoProgram
} from './majordomo.handler';
import { providerCommissionBpsFor } from '@/api/lib/majordomo';

const now = new Date('2026-12-11T12:00:00Z');
const dbFacts = (overrides: Partial<MajordomoDbFacts> = {}): MajordomoDbFacts => ({
  signedUpAt: new Date('2026-08-01T00:00:00Z'),
  paidMinutes: 100 * 60,
  agreementsWithCare: 3,
  hasDocumentCredential: true,
  metOnCall: true,
  recentNoShows: 0,
  lastCareAt: new Date('2026-12-09T00:00:00Z'),
  fastTracked: false,
  ...overrides
});
const row = (status: string): MajordomoRow => ({
  userId: 'h1',
  status,
  pausedReason: null,
  appliedAt: now,
  approvedAt: status === 'active' ? now : null,
  approvedByUserId: null,
  statusChangedAt: now,
  createdAt: now
});
const ups = Array.from({ length: 12 }, () => ({ thumbs: 'up', compliments: [] as Array<string> }));

const layer = (
  options: {
    facts?: MajordomoDbFacts;
    current?: MajordomoRow | null;
    calls?: Array<string>;
    fastTrack?: 'ok' | 'insufficient' | 'already';
  } = {}
) =>
  Layer.mergeAll(
    makeMajordomoRepoTest({
      facts: () => Effect.succeed(options.facts ?? dbFacts()),
      find: () => Effect.succeed(options.current ?? null),
      apply: () => {
        options.calls?.push('apply');
        return Effect.succeed(options.current ? null : row('applied'));
      },
      approve: ({ welcomeHugs }) => {
        options.calls?.push(`approve:${welcomeHugs}`);
        return Effect.succeed(row('active'));
      },
      setStatus: (_id, status) => {
        options.calls?.push(`status:${status}`);
        return Effect.succeed(row(status));
      },
      fastTrack: (_id, hugs) => {
        options.calls?.push(`fast-track:${hugs}`);
        return Effect.succeed(
          options.fastTrack === 'insufficient'
            ? { ok: false, reason: 'insufficient', balance: 50 }
            : options.fastTrack === 'already'
              ? { ok: false, reason: 'already' }
              : { ok: true, balance: 20 }
        );
      }
    }),
    makeRatingRepoTest({ recentForHelper: () => Effect.succeed(ups) }),
    makeApprovalRepoTest({ findCurrentByUserId: () => Effect.succeed({} as never) }),
    makeSafetyVerificationRepoTest({
      findLive: () =>
        Effect.succeed({ status: 'verified', expiresOn: '2027-06-01', route: 'credibled' } as never)
    } as never),
    makeUserRepoTest({
      findById: () => Effect.fail(new DBNotFoundError({ entity: 'user', value: 'x' }))
    } as never)
  );

const failureOf = (exit: Exit.Exit<unknown, { _tag: string }>) =>
  Exit.isFailure(exit) ? Option.getOrThrow(Cause.failureOption(exit.cause)) : null;

describe('Majordomo programs', () => {
  it('shows a helper where they stand, with the 15% and 12% rates', async () => {
    const result = await Effect.runPromise(
      myMajordomoProgram('h1', now).pipe(Effect.provide(layer()))
    );
    expect(result.progress.eligible).toBe(true);
    expect(result.commission).toEqual({ standardPercent: 15, majordomoPercent: 12 });
    expect(result.majordomo).toBeNull();
  });

  it('lets an eligible helper apply once', async () => {
    const calls: Array<string> = [];
    const exit = await Effect.runPromiseExit(
      applyMajordomoProgram('h1', now).pipe(Effect.provide(layer({ calls })))
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(calls).toEqual(['apply']);
    const again = await Effect.runPromiseExit(
      applyMajordomoProgram('h1', now).pipe(Effect.provide(layer({ current: row('applied') })))
    );
    expect(failureOf(again)?._tag).toBe('MajordomoAlreadyAppliedError');
  });

  it('refuses an application or approval while rules are missing', async () => {
    const short = layer({ facts: dbFacts({ paidMinutes: 50 * 60, metOnCall: false }) });
    const apply = await Effect.runPromiseExit(
      applyMajordomoProgram('h1', now).pipe(Effect.provide(short))
    );
    expect(failureOf(apply)).toMatchObject({
      _tag: 'MajordomoNotEligibleError',
      missing: ['hours', 'call']
    });
    const approve = await Effect.runPromiseExit(
      approveMajordomoProgram({ adminUserId: 'admin', userId: 'h1', now }).pipe(
        Effect.provide(short)
      )
    );
    expect(failureOf(approve)?._tag).toBe('MajordomoNotEligibleError');
  });

  it('approves with 200 welcome hugs, and declines only an application', async () => {
    const calls: Array<string> = [];
    await Effect.runPromise(
      approveMajordomoProgram({ adminUserId: 'admin', userId: 'h1', now }).pipe(
        Effect.provide(layer({ calls }))
      )
    );
    expect(calls).toEqual(['approve:200']);
    const declined = await Effect.runPromise(
      declineMajordomoProgram('h1').pipe(Effect.provide(layer({ current: row('applied') })))
    );
    expect(declined.majordomo?.status).toBe('declined');
    const notApplied = await Effect.runPromiseExit(
      declineMajordomoProgram('h1').pipe(Effect.provide(layer({ current: row('active') })))
    );
    expect(failureOf(notApplied)?._tag).toBe('MajordomoHelperNotFoundError');
  });

  it('spends 200 hugs to skip only the tenure wait', async () => {
    const newcomer = { facts: dbFacts({ signedUpAt: new Date('2026-12-01T00:00:00Z') }) };
    const calls: Array<string> = [];
    await Effect.runPromise(
      fastTrackProgram('h1', now).pipe(Effect.provide(layer({ ...newcomer, calls })))
    );
    expect(calls).toEqual(['fast-track:200']);
    const notNeeded = await Effect.runPromiseExit(
      fastTrackProgram('h1', now).pipe(Effect.provide(layer()))
    );
    expect(failureOf(notNeeded)).toMatchObject({ reason: 'not_needed' });
    const poor = await Effect.runPromiseExit(
      fastTrackProgram('h1', now).pipe(
        Effect.provide(layer({ ...newcomer, fastTrack: 'insufficient' }))
      )
    );
    expect(failureOf(poor)).toMatchObject({ reason: 'insufficient' });
  });

  it('freezes new contracts at 12% only while the helper is an active Majordomo', async () => {
    const rate = (current: MajordomoRow | null) =>
      Effect.runPromise(providerCommissionBpsFor('h1').pipe(Effect.provide(layer({ current }))));
    expect(await rate(row('active'))).toBe(1200);
    expect(await rate(row('paused'))).toBe(1500);
    expect(await rate(null)).toBe(1500);
    // Without the Majordomo store (older programs), the standard rate.
    expect(await Effect.runPromise(providerCommissionBpsFor('h1'))).toBe(1500);
  });
});

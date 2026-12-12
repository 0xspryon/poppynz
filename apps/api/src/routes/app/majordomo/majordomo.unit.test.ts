import {
  makeApprovalRepoTest,
  makeMajordomoRepoTest,
  makeRatingRepoTest,
  makeSafetyVerificationRepoTest,
  makeSessionRepoTest,
  makeUserRepoTest,
  DBNotFoundError,
  type HelperThumbsDown,
  type MajordomoDbFacts,
  type MajordomoListRow,
  type MajordomoRow,
  type Session,
  type User
} from '@repo/db';
import { SqlError } from '@effect/sql/SqlError';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import {
  adminMajordomoProgram,
  adminMajordomoRouteProgram,
  applyMajordomoProgram,
  applyMajordomoRouteProgram,
  approveMajordomoProgram,
  approveMajordomoRouteProgram,
  declineMajordomoProgram,
  declineMajordomoRouteProgram,
  fastTrackProgram,
  fastTrackRouteProgram,
  helperThumbsDownProgram,
  helperThumbsDownRouteProgram,
  myMajordomoProgram,
  myMajordomoRouteProgram,
  revokeMajordomoProgram,
  revokeMajordomoRouteProgram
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
    hugs?: number;
    candidates?: Array<string>;
    list?: Array<MajordomoListRow>;
    thumbsDown?: Array<HelperThumbsDown>;
    /** Every repo call fails, as when the database is down. */
    down?: boolean;
  } = {}
) =>
  Layer.mergeAll(
    makeMajordomoRepoTest({
      facts: () => (options.down ? down() : Effect.succeed(options.facts ?? dbFacts())),
      find: () => (options.down ? down() : Effect.succeed(options.current ?? null)),
      hugBalance: () => Effect.succeed(options.hugs ?? 0),
      listCandidateIds: () => Effect.succeed(options.candidates ?? []),
      list: () => (options.down ? down() : Effect.succeed(options.list ?? [])),
      apply: () => {
        options.calls?.push('apply');
        return Effect.succeed(options.current ? null : row('applied'));
      },
      approve: ({ welcomeHugs }) => {
        options.calls?.push(`approve:${welcomeHugs}`);
        return Effect.succeed(row('active'));
      },
      setStatus: (_id, status, _reason, from) => {
        // Like the database: nothing changes unless the row is in a `from` status.
        if (from && !from.some((allowed) => allowed === options.current?.status)) {
          return Effect.succeed(null);
        }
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
    makeRatingRepoTest({
      recentForHelper: () => Effect.succeed(ups),
      listDownForHelper: () => (options.down ? down() : Effect.succeed(options.thumbsDown ?? []))
    }),
    makeApprovalRepoTest({ findCurrentByUserId: () => Effect.succeed({} as never) }),
    makeSafetyVerificationRepoTest({
      findLive: () =>
        Effect.succeed({ status: 'verified', expiresOn: '2027-06-01', route: 'credibled' } as never)
    } as never),
    makeUserRepoTest({
      findById: (id: string) =>
        options.candidates?.includes(id)
          ? Effect.succeed({ id, name: `Helper ${id}`, email: `${id}@x.test` } as User)
          : Effect.fail(new DBNotFoundError({ entity: 'user', value: 'x' }))
    } as never)
  );

const down = () => Effect.fail(new SqlError({ cause: 'down', message: 'down' }));

const failureOf = (exit: Exit.Exit<unknown, { _tag: string }>) =>
  Exit.isFailure(exit) ? Option.getOrThrow(Cause.failureOption(exit.cause)) : null;

describe('Majordomo programs', () => {
  it('shows a helper where they stand, with the 15% and 12% rates', async () => {
    const result = await Effect.runPromise(
      myMajordomoProgram('h1', now).pipe(Effect.provide(layer()))
    );
    expect(result.progress.eligible).toBe(true);
    expect(result.commission).toEqual({ standardPercent: 15, majordomoPercent: 12, respitePercent: 10 });
    expect(result.majordomo).toBeNull();
  });

  it('tells the card whether the fast track can be used, and why not', async () => {
    const newcomer = dbFacts({ signedUpAt: new Date('2026-12-01T00:00:00Z') });
    const fastTrack = async (facts: MajordomoDbFacts, hugs: number) =>
      (
        await Effect.runPromise(
          myMajordomoProgram('h1', now).pipe(Effect.provide(layer({ facts, hugs })))
        )
      ).fastTrack;
    expect(await fastTrack(newcomer, 200)).toEqual({ hugs: 200, blockedBy: null });
    expect(await fastTrack(newcomer, 199)).toEqual({ hugs: 199, blockedBy: 'insufficient' });
    expect(await fastTrack({ ...newcomer, metOnCall: false }, 500)).toEqual({
      hugs: 500,
      blockedBy: 'other_requirements'
    });
    expect(await fastTrack(dbFacts(), 500)).toEqual({ hugs: 500, blockedBy: 'not_needed' });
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

  it('keeps the hugs while another requirement is still unmet', async () => {
    const calls: Array<string> = [];
    const facts = dbFacts({ signedUpAt: new Date('2026-12-01T00:00:00Z'), paidMinutes: 10 * 60 });
    const exit = await Effect.runPromiseExit(
      fastTrackProgram('h1', now).pipe(Effect.provide(layer({ facts, calls })))
    );
    expect(failureOf(exit)).toMatchObject({
      _tag: 'MajordomoFastTrackError',
      reason: 'other_requirements'
    });
    expect(calls).toEqual([]);
  });

  it('revokes only an active or paused Majordomo', async () => {
    const revoke = (current: MajordomoRow | null, calls: Array<string> = []) =>
      Effect.runPromiseExit(
        revokeMajordomoProgram('h1').pipe(Effect.provide(layer({ current, calls })))
      );
    for (const status of ['active', 'paused']) {
      const calls: Array<string> = [];
      expect(Exit.isSuccess(await revoke(row(status), calls))).toBe(true);
      expect(calls).toEqual(['status:revoked']);
    }
    for (const status of ['applied', 'declined', 'revoked']) {
      const calls: Array<string> = [];
      expect(failureOf(await revoke(row(status), calls))).toMatchObject({
        _tag: 'MajordomoNotRevocableError',
        status
      });
      expect(calls).toEqual([]);
    }
    expect(failureOf(await revoke(null))?._tag).toBe('MajordomoHelperNotFoundError');
    const malformed = await Effect.runPromiseExit(
      revokeMajordomoProgram('no such id!').pipe(Effect.provide(layer()))
    );
    expect(failureOf(malformed)?._tag).toBe('MajordomoHelperNotFoundError');
  });

  it('lists a helper’s thumbs down with reason and note for the team', async () => {
    const thumbsDown: Array<HelperThumbsDown> = [
      {
        ratingId: 'r1',
        sessionId: 's1',
        reason: 'late',
        note: 'Forty minutes late.',
        ratedAt: new Date('2026-12-10T18:00:00Z'),
        sessionStartsAt: new Date('2026-12-10T09:00:00Z'),
        familyName: 'Priya Family',
        counted: true
      }
    ];
    const result = await Effect.runPromise(
      helperThumbsDownProgram('h1').pipe(Effect.provide(layer({ thumbsDown })))
    );
    expect(result.thumbsDown).toEqual([
      {
        ratingId: 'r1',
        reason: 'late',
        note: 'Forty minutes late.',
        ratedAt: '2026-12-10T18:00:00.000Z',
        sessionStartsAt: '2026-12-10T09:00:00.000Z',
        familyName: 'Priya Family',
        counted: true
      }
    ]);
    const malformed = await Effect.runPromiseExit(
      helperThumbsDownProgram('no such id!').pipe(Effect.provide(layer()))
    );
    expect(failureOf(malformed)?._tag).toBe('MajordomoHelperNotFoundError');
  });

  it('shows admins the applications, the helpers on the way and the Majordomos', async () => {
    const listRow = (userId: string, status: string): MajordomoListRow => ({
      ...row(status),
      userId,
      name: `Helper ${userId}`,
      email: `${userId}@x.test`
    });
    const result = await Effect.runPromise(
      adminMajordomoProgram(now).pipe(
        Effect.provide(
          layer({
            candidates: ['h2'],
            list: [listRow('h3', 'applied'), listRow('h4', 'active'), listRow('h5', 'declined')]
          })
        )
      )
    );
    expect(result.candidates).toMatchObject([{ userId: 'h2', name: 'Helper h2', eligible: true }]);
    expect(result.applications).toMatchObject([{ userId: 'h3', eligible: true }]);
    expect(result.majordomos.map((majordomo) => [majordomo.userId, majordomo.status])).toEqual([
      ['h4', 'active']
    ]);
    expect(result.targets).toMatchObject({ paidHours: 100, tenureDays: 90, fastTrackHugs: 200 });
  });

  it('answers a database failure as MajordomoRepoError, never a defect', async () => {
    const broken = layer({ down: true });
    const programs = [
      myMajordomoProgram('h1', now),
      fastTrackProgram('h1', now),
      applyMajordomoProgram('h1', now),
      adminMajordomoProgram(now),
      approveMajordomoProgram({ adminUserId: 'admin', userId: 'h1', now }),
      declineMajordomoProgram('h1'),
      revokeMajordomoProgram('h1'),
      helperThumbsDownProgram('h1')
    ];
    for (const program of programs) {
      const exit = await Effect.runPromiseExit(
        (program as Effect.Effect<unknown, { _tag: string }, never>).pipe(Effect.provide(broken))
      );
      expect(failureOf(exit)?._tag).toBe('MajordomoRepoError');
    }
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

describe('Majordomo routes: who may call them', () => {
  // A signed-in member holding exactly these permissions.
  const asUser = (grants: ReadonlyArray<string>, options: Parameters<typeof layer>[0] = {}) =>
    Layer.mergeAll(
      layer(options),
      makeAuthServiceTest({
        getSession: () => Effect.succeed({ user: { id: 'h1' }, session: { id: 'session-1' } }),
        userHasPermission: (_headers, permissions) =>
          Effect.succeed(
            Object.entries(permissions).every(([resource, actions]) =>
              (actions as Array<string>).every((action) => grants.includes(`${resource}:${action}`))
            )
          )
      } as never),
      makeUserRepoTest({
        findById: (id) => Effect.succeed({ id, name: id, email: `${id}@x.test` } as User),
        findByEmail: () => Effect.die('unused')
      }),
      makeSessionRepoTest({
        findById: () => Effect.succeed({ id: 'session-1', userId: 'h1' } as Session)
      })
    );
  const run = (program: Effect.Effect<unknown, { _tag: string }, any>, grants: Array<string>) =>
    Effect.runPromiseExit(
      program.pipe(Effect.provide(asUser(grants, { current: row('active') }))) as Effect.Effect<
        unknown,
        { _tag: string },
        never
      >
    );
  const headers = new Headers();
  const HELPER = ['majordomo:read', 'majordomo:fast-track', 'majordomo:apply'];
  const without = (permission: string) => HELPER.filter((held) => held !== permission);

  it('lets a helper read their card only with majordomo:read', async () => {
    expect(Exit.isSuccess(await run(myMajordomoRouteProgram(headers, now), ['majordomo:read']))).toBe(
      true
    );
    expect(
      failureOf(await run(myMajordomoRouteProgram(headers, now), without('majordomo:read')))?._tag
    ).toBe('ForbiddenError');
    // An admin's permission doesn't open a helper's card.
    expect(
      failureOf(await run(myMajordomoRouteProgram(headers, now), ['majordomo:manage']))?._tag
    ).toBe('ForbiddenError');
  });

  it('needs majordomo:fast-track for the fast track and majordomo:apply to apply', async () => {
    // Past the permission the programs answer for themselves (this helper
    // has served the wait and is already a Majordomo).
    expect(
      failureOf(await run(fastTrackRouteProgram(headers, now), ['majordomo:fast-track']))?._tag
    ).toBe('MajordomoFastTrackError');
    expect(
      failureOf(await run(fastTrackRouteProgram(headers, now), without('majordomo:fast-track')))
        ?._tag
    ).toBe('ForbiddenError');
    expect(
      failureOf(await run(applyMajordomoRouteProgram(headers, now), ['majordomo:apply']))?._tag
    ).toBe('MajordomoAlreadyAppliedError');
    expect(
      failureOf(await run(applyMajordomoRouteProgram(headers, now), without('majordomo:apply')))
        ?._tag
    ).toBe('ForbiddenError');
  });

  it('keeps the board, its decisions and the thumbs-down reasons to majordomo:manage', async () => {
    const admin = [
      () => adminMajordomoRouteProgram(headers, now),
      () => approveMajordomoRouteProgram(headers, 'h1', now),
      () => declineMajordomoRouteProgram(headers, 'h1'),
      () => revokeMajordomoRouteProgram(headers, 'h1'),
      () => helperThumbsDownRouteProgram(headers, 'h1')
    ];
    for (const program of admin) {
      // A helper's own permissions, the rated helper included, open none of it.
      expect(failureOf(await run(program(), HELPER))?._tag).toBe('ForbiddenError');
      expect(failureOf(await run(program(), ['majordomo:manage']))?._tag).not.toBe(
        'ForbiddenError'
      );
    }
    expect(
      Exit.isSuccess(await run(helperThumbsDownRouteProgram(headers, 'h1'), ['majordomo:manage']))
    ).toBe(true);
    expect(
      Exit.isSuccess(await run(revokeMajordomoRouteProgram(headers, 'h1'), ['majordomo:manage']))
    ).toBe(true);
  });

  it('answers 401-style when nobody is signed in', async () => {
    const anonymous = Layer.mergeAll(
      layer(),
      makeAuthServiceTest({ getSession: () => Effect.succeed(null) } as never),
      makeSessionRepoTest({ findById: () => Effect.die('unused') })
    );
    const exit = await Effect.runPromiseExit(
      myMajordomoRouteProgram(headers, now).pipe(Effect.provide(anonymous)) as Effect.Effect<
        unknown,
        { _tag: string },
        never
      >
    );
    expect(failureOf(exit)?._tag).toBe('UnauthorizedError');
  });
});

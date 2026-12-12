import { SqlError } from '@effect/sql/SqlError';
import {
  DBNotFoundError,
  makePointsRepoTest,
  makeSessionRepoTest,
  makeUserRepoTest,
  type PointsRedemptionRow,
  type Session,
  type User
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import {
  adjustProgram,
  adjustValidationError,
  adminListProgram,
  adminListRouteProgram,
  adminMemberProgram,
  adminMemberRouteProgram,
  redeemProgram,
  resolveProgram,
  summaryProgram,
  summaryRouteProgram
} from './points.handler';

const NOW = new Date('2026-12-10T15:00:00Z');
const down = () => Effect.fail(new SqlError({ cause: 'down', message: 'down' }));

const failureTag = <A, E extends { _tag: string }>(exit: Exit.Exit<A, E>) =>
  Exit.isFailure(exit) ? Option.getOrUndefined(Cause.failureOption(exit.cause))?._tag : undefined;

const run = <A, E extends { _tag: string }>(
  effect: Effect.Effect<A, E, any>,
  layer: Layer.Layer<any, any, any>
) => Effect.runPromiseExit(effect.pipe(Effect.provide(layer)) as Effect.Effect<A, E>);

const redemption = (overrides: Partial<PointsRedemptionRow> = {}): PointsRedemptionRow => ({
  id: '0193b0b0-0000-7000-8000-000000000001',
  userId: 'fam-1',
  rewardKey: 'care-hour',
  points: 500,
  status: 'requested',
  note: null,
  handledAt: null,
  createdAt: NOW,
  ...overrides
});

describe('summaryProgram', () => {
  it('returns balance, history, requests, the rewards for the role and the rules', async () => {
    const exit = await run(
      summaryProgram('fam-1', 'family'),
      makePointsRepoTest({
        balance: () => Effect.succeed(620),
        listEntries: (_userId, limit) => {
          expect(limit).toBe(101);
          return Effect.succeed([
            {
              id: 'e1',
              userId: 'fam-1',
              points: 20,
              kind: 'paid_hours',
              sourceKey: 'hours:s1:fam-1',
              note: null,
              createdAt: NOW
            }
          ]);
        },
        listRedemptions: () => Effect.succeed([redemption()])
      })
    );
    expect(Exit.isSuccess(exit) && exit.value).toEqual({
      balance: 620,
      entries: [
        { id: 'e1', points: 20, kind: 'paid_hours', note: null, createdAt: NOW.toISOString() }
      ],
      entriesTruncated: false,
      redemptions: [
        {
          id: redemption().id,
          rewardKey: 'care-hour',
          points: 500,
          status: 'requested',
          note: null,
          createdAt: NOW.toISOString(),
          handledAt: null
        }
      ],
      rewards: [{ key: 'care-hour', points: 500 }],
      rules: {
        pointsPerPaidHour: 10,
        settleDays: 7,
        referralBonusPoints: 200,
        referralQualifyingHours: 10,
        waitlistSignupPoints: 100,
        referralSignupPoints: 75,
        referralSignupLimit: 10,
        profileApprovedPoints: 50,
        profileFastPoints: 50,
        profileFastDays: 3
      }
    });
  });

  it('shows the newest 100 entries and says when the history was cut', async () => {
    const entry = (n: number) => ({
      id: `e${n}`,
      userId: 'fam-1',
      points: 1,
      kind: 'adjustment',
      sourceKey: `adjustment:${n}`,
      note: null,
      createdAt: NOW
    });
    const withEntries = (count: number) =>
      run(
        summaryProgram('fam-1', 'family'),
        makePointsRepoTest({
          listEntries: (_userId, limit) =>
            Effect.succeed(Array.from({ length: Math.min(count, limit) }, (_, n) => entry(n)))
        })
      );
    const cut = await withEntries(250);
    expect(Exit.isSuccess(cut) && cut.value.entries.length).toBe(100);
    expect(Exit.isSuccess(cut) && cut.value.entries[99]!.id).toBe('e99');
    expect(Exit.isSuccess(cut) && cut.value.entriesTruncated).toBe(true);
    const whole = await withEntries(100);
    expect(Exit.isSuccess(whole) && whole.value.entries.length).toBe(100);
    expect(Exit.isSuccess(whole) && whole.value.entriesTruncated).toBe(false);
  });

  it('offers helpers the check fee credit and admins no rewards', async () => {
    const helper = await run(summaryProgram('h-1', 'service-provider'), makePointsRepoTest({}));
    expect(Exit.isSuccess(helper) && helper.value.rewards).toEqual([
      { key: 'check-fee-credit', points: 300 }
    ]);
    const admin = await run(summaryProgram('a-1', 'admin'), makePointsRepoTest({}));
    expect(Exit.isSuccess(admin) && admin.value.rewards).toEqual([]);
  });

  it('reports a database failure as one', async () => {
    const exit = await run(summaryProgram('fam-1', 'family'), makePointsRepoTest({ balance: down }));
    expect(failureTag(exit)).toBe('PointsRepoError');
  });
});

describe('redeemProgram', () => {
  const redeemLayer = (result: 'ok' | 'short', seen: Array<unknown> = []) =>
    makePointsRepoTest({
      redeem: (input) => {
        seen.push(input);
        return Effect.succeed(
          result === 'ok'
            ? { ok: true as const, redemption: redemption(), balance: 120 }
            : { ok: false as const, reason: 'insufficient' as const, balance: 499 }
        );
      }
    });

  it('spends the reward price from the rules, not from the request', async () => {
    const seen: Array<unknown> = [];
    const exit = await run(
      redeemProgram('fam-1', 'family', { reward: 'care-hour', points: 1 }),
      redeemLayer('ok', seen)
    );
    expect(Exit.isSuccess(exit) && exit.value.balance).toBe(120);
    expect(seen).toEqual([{ userId: 'fam-1', rewardKey: 'care-hour', points: 500 }]);
  });

  it('refuses when the balance is too low', async () => {
    const exit = await run(redeemProgram('fam-1', 'family', { reward: 'care-hour' }), redeemLayer('short'));
    expect(failureTag(exit)).toBe('PointsInsufficientError');
  });

  it("refuses another role's reward, an unknown reward, and admins", async () => {
    for (const [role, reward] of [
      ['service-provider', 'care-hour'],
      ['family', 'check-fee-credit'],
      ['family', 'free-money'],
      ['admin', 'care-hour']
    ] as const) {
      const seen: Array<unknown> = [];
      const exit = await run(redeemProgram('u', role, { reward }), redeemLayer('ok', seen));
      expect(failureTag(exit)).toBe('PointsRewardUnavailableError');
      expect(seen).toEqual([]);
    }
  });

  it('refuses a malformed body', async () => {
    for (const body of [{}, { reward: 5 }, null, 'care-hour']) {
      const exit = await run(redeemProgram('fam-1', 'family', body), redeemLayer('ok'));
      expect(failureTag(exit)).toBe('RequestValidationError');
    }
  });

  it('reports a database failure as one', async () => {
    const exit = await run(
      redeemProgram('fam-1', 'family', { reward: 'care-hour' }),
      makePointsRepoTest({ redeem: down })
    );
    expect(failureTag(exit)).toBe('PointsRepoError');
  });
});

describe('adminListProgram', () => {
  it('defaults to open requests and ignores an unknown status', async () => {
    const statuses: Array<string> = [];
    const layer = makePointsRepoTest({
      listRedemptionsByStatus: (status) => {
        statuses.push(status);
        return Effect.succeed([]);
      }
    });
    await run(adminListProgram(undefined), layer);
    await run(adminListProgram('fulfilled'), layer);
    await run(adminListProgram('drop table'), layer);
    expect(statuses).toEqual(['requested', 'fulfilled', 'requested']);
  });
});

describe('resolveProgram', () => {
  const id = redemption().id;
  const resolveLayer = (reason?: 'not_found' | 'already_handled', seen: Array<unknown> = []) =>
    makePointsRepoTest({
      resolveRedemption: (input) => {
        seen.push(input);
        return Effect.succeed(
          reason
            ? { ok: false as const, reason }
            : { ok: true as const, redemption: redemption({ status: 'cancelled' }) }
        );
      }
    });

  it('passes the action, the admin and a trimmed note', async () => {
    const seen: Array<unknown> = [];
    const exit = await run(
      resolveProgram('admin-1', id, { action: 'cancel', note: '  duplicate  ' }),
      resolveLayer(undefined, seen)
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(seen).toEqual([{ id, action: 'cancel', adminUserId: 'admin-1', note: 'duplicate' }]);
  });

  it('maps a missing or already handled request', async () => {
    expect(failureTag(await run(resolveProgram('a', id, { action: 'fulfil' }), resolveLayer('not_found')))).toBe(
      'PointsRedemptionNotFoundError'
    );
    expect(
      failureTag(await run(resolveProgram('a', id, { action: 'fulfil' }), resolveLayer('already_handled')))
    ).toBe('PointsRedemptionAlreadyHandledError');
  });

  it('treats a malformed id as not found without touching the database', async () => {
    const seen: Array<unknown> = [];
    const exit = await run(resolveProgram('a', 'nope', { action: 'fulfil' }), resolveLayer(undefined, seen));
    expect(failureTag(exit)).toBe('PointsRedemptionNotFoundError');
    expect(seen).toEqual([]);
  });

  it('refuses an unknown action', async () => {
    const exit = await run(resolveProgram('a', id, { action: 'approve' }), resolveLayer());
    expect(failureTag(exit)).toBe('RequestValidationError');
  });
});

describe('adjustProgram', () => {
  const adjustLayer = (
    options: { result?: 'ok' | 'negative'; findFails?: boolean } = {},
    seen: Array<unknown> = []
  ) =>
    Layer.mergeAll(
      makePointsRepoTest({
        adjust: (input) => {
          seen.push(input);
          return Effect.succeed(
            options.result === 'negative'
              ? { ok: false as const, reason: 'would_go_negative' as const, balance: 30 }
              : { ok: true as const, balance: 80 }
          );
        }
      }),
      makeUserRepoTest({
        findById: () => Effect.die('unused'),
        findByEmail: (email) =>
          options.findFails
            ? Effect.fail(new DBNotFoundError({ entity: 'user', value: email }))
            : Effect.succeed({ id: `id-of-${email}` } as User)
      })
    );

  it('looks the person up by email (lowercased) and records the adjustment', async () => {
    const seen: Array<unknown> = [];
    const exit = await run(
      adjustProgram('admin-1', { email: ' Ana@Example.com ', points: 50, note: 'Welcome gift' }),
      adjustLayer({}, seen)
    );
    expect(Exit.isSuccess(exit) && exit.value).toEqual({ userId: 'id-of-ana@example.com', balance: 80 });
    expect(seen).toEqual([
      { userId: 'id-of-ana@example.com', points: 50, note: 'Welcome gift', adminUserId: 'admin-1' }
    ]);
  });

  it('refuses 0, fractions, huge amounts and a missing reason', async () => {
    for (const body of [
      { email: 'a@b.c', points: 0, note: 'reason' },
      { email: 'a@b.c', points: 1.5, note: 'reason' },
      { email: 'a@b.c', points: 10_001, note: 'reason' },
      { email: 'a@b.c', points: -10_001, note: 'reason' },
      { email: 'a@b.c', points: 5, note: ' ' }
    ]) {
      const exit = await run(adjustProgram('admin-1', body), adjustLayer());
      expect(failureTag(exit)).toBe('RequestValidationError');
    }
  });

  it('allows the largest amount either way and names the limit when refusing', async () => {
    for (const points of [10_000, -10_000]) {
      const exit = await run(
        adjustProgram('admin-1', { email: 'a@b.c', points, note: 'reason' }),
        adjustLayer()
      );
      expect(Exit.isSuccess(exit)).toBe(true);
    }
    expect(adjustValidationError.message).toContain('10000');
  });

  it('reports an unknown email and a balance that would go below 0', async () => {
    const body = { email: 'a@b.c', points: -50, note: 'Correction' };
    expect(failureTag(await run(adjustProgram('a', body), adjustLayer({ findFails: true })))).toBe(
      'PointsUserNotFoundError'
    );
    expect(failureTag(await run(adjustProgram('a', body), adjustLayer({ result: 'negative' })))).toBe(
      'PointsWouldGoNegativeError'
    );
  });
});

describe('adminMemberProgram', () => {
  const memberLayer = (find: 'found' | 'missing' | 'down') =>
    Layer.mergeAll(
      makePointsRepoTest({
        balance: (userId) => Effect.succeed(userId === 'helper-1' ? 240 : 0),
        listRedemptions: () => Effect.succeed([redemption({ userId: 'helper-1' })])
      }),
      makeUserRepoTest({
        findById: (id) =>
          find === 'found'
            ? Effect.succeed({ id, role: 'service-provider' } as User)
            : find === 'missing'
              ? Effect.fail(new DBNotFoundError({ entity: 'user', value: id }))
              : down(),
        findByEmail: () => Effect.die('unused')
      })
    );

  it("returns the member's own summary, with the rewards for their role", async () => {
    const exit = await run(adminMemberProgram('helper-1'), memberLayer('found'));
    expect(Exit.isSuccess(exit) && exit.value).toMatchObject({
      balance: 240,
      entries: [],
      redemptions: [{ rewardKey: 'care-hour', status: 'requested' }]
    });
  });

  it('reports an unknown or malformed id as not found, a database failure as unavailable', async () => {
    expect(failureTag(await run(adminMemberProgram('gone'), memberLayer('missing')))).toBe(
      'PointsUserNotFoundError'
    );
    expect(failureTag(await run(adminMemberProgram('a b/../c'), memberLayer('found')))).toBe(
      'PointsUserNotFoundError'
    );
    expect(failureTag(await run(adminMemberProgram('helper-1'), memberLayer('down')))).toBe(
      'PointsRepoError'
    );
  });
});

describe('permissions', () => {
  const asUser = (grants: ReadonlyArray<string>) =>
    Layer.mergeAll(
      makePointsRepoTest({}),
      makeAuthServiceTest({
        getSession: () => Effect.succeed({ user: { id: 'u-1' }, session: { id: 'session-1' } }),
        userHasPermission: (_headers, permissions) =>
          Effect.succeed(
            Object.entries(permissions).every(([resource, actions]) =>
              (actions as Array<string>).every((action) => grants.includes(`${resource}:${action}`))
            )
          )
      } as never),
      makeUserRepoTest({
        findById: (id) => Effect.succeed({ id, name: id, email: `${id}@x.test`, role: 'family' } as User),
        findByEmail: () => Effect.die('unused')
      }),
      makeSessionRepoTest({
        findById: () => Effect.succeed({ id: 'session-1', userId: 'u-1' } as Session)
      })
    );

  it('needs points:read for the summary', async () => {
    expect(Exit.isSuccess(await run(summaryRouteProgram(new Headers()), asUser(['points:read'])))).toBe(true);
    expect(failureTag(await run(summaryRouteProgram(new Headers()), asUser([])))).toBe('ForbiddenError');
  });

  it("needs points:manage to read another member's club", async () => {
    expect(
      failureTag(
        await run(adminMemberRouteProgram(new Headers(), 'u-2'), asUser(['points:read', 'points:redeem']))
      )
    ).toBe('ForbiddenError');
    expect(
      Exit.isSuccess(await run(adminMemberRouteProgram(new Headers(), 'u-2'), asUser(['points:manage'])))
    ).toBe(true);
  });

  it('needs points:manage for the admin list, which members do not have', async () => {
    expect(
      failureTag(await run(adminListRouteProgram(new Headers(), undefined), asUser(['points:read', 'points:redeem'])))
    ).toBe('ForbiddenError');
    expect(
      Exit.isSuccess(await run(adminListRouteProgram(new Headers(), undefined), asUser(['points:manage'])))
    ).toBe(true);
  });
});

import {
  makeRatingRepoTest,
  makeSessionRepoTest,
  makeUserRepoTest,
  type RatingInput,
  type Session,
  type User
} from '@repo/db';
import { SqlError } from '@effect/sql/SqlError';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import {
  listPendingRatingsProgram,
  listPendingRatingsRouteProgram,
  rateSessionProgram,
  rateSessionRouteProgram
} from './ratings.handler';

const now = new Date('2026-12-11T12:00:00Z');
const session = {
  sessionId: '0193d000-0000-7000-8000-000000000001',
  contractId: '0193d000-0000-7000-8000-0000000000c1',
  helperUserId: 'helper-1',
  endsAt: new Date('2026-12-10T15:00:00Z')
};
const failureTag = (exit: Exit.Exit<unknown, { _tag: string }>) =>
  Exit.isFailure(exit) ? Option.getOrThrow(Cause.failureOption(exit.cause))._tag : 'success';

const run = (body: unknown, options: { found?: boolean; saved?: Array<RatingInput> } = {}) =>
  Effect.runPromiseExit(
    rateSessionProgram({ familyUserId: 'family-1', body, now }).pipe(
      Effect.provide(
        makeRatingRepoTest({
          findRateableSession: (id, family) =>
            Effect.succeed(
              options.found === false || id !== session.sessionId || family !== 'family-1'
                ? null
                : session
            ),
          upsert: (input) => {
            options.saved?.push(input);
            return Effect.succeed({
              id: 'r1',
              ...input,
              compliments: [...input.compliments],
              createdAt: now,
              updatedAt: now
            });
          }
        })
      )
    )
  );

describe('rateSessionProgram', () => {
  it('saves a thumbs up with its compliments, de-duplicated', async () => {
    const saved: Array<RatingInput> = [];
    const exit = await run(
      { sessionId: session.sessionId, thumbs: 'up', compliments: ['on_time', 'on_time', 'caring'] },
      { saved }
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(saved[0]).toMatchObject({
      helperUserId: 'helper-1',
      thumbs: 'up',
      compliments: ['on_time', 'caring'],
      reason: null
    });
  });

  it('needs a reason for a thumbs down, and drops compliments', async () => {
    expect(failureTag(await run({ sessionId: session.sessionId, thumbs: 'down' }))).toBe(
      'InvalidRatingError'
    );
    const saved: Array<RatingInput> = [];
    await run(
      { sessionId: session.sessionId, thumbs: 'down', reason: 'late', compliments: ['tidy'] },
      { saved }
    );
    expect(saved[0]).toMatchObject({ thumbs: 'down', reason: 'late', compliments: [] });
  });

  it('refuses unknown compliments, other families’ visits and old visits', async () => {
    expect(
      failureTag(await run({ sessionId: session.sessionId, thumbs: 'up', compliments: ['rude'] }))
    ).toBe('InvalidRatingError');
    expect(
      failureTag(await run({ sessionId: session.sessionId, thumbs: 'up' }, { found: false }))
    ).toBe('RatingSessionNotFoundError');
    session.endsAt = new Date('2026-11-01T00:00:00Z');
    expect(failureTag(await run({ sessionId: session.sessionId, thumbs: 'up' }))).toBe(
      'RatingClosedError'
    );
    session.endsAt = new Date('2026-12-10T15:00:00Z');
  });
});

describe('rateSessionProgram: bad ids and a failing database', () => {
  it('answers a malformed session id as an invalid rating, before the database', async () => {
    let asked = 0;
    const rate = (sessionId: unknown) =>
      Effect.runPromiseExit(
        rateSessionProgram({
          familyUserId: 'family-1',
          body: { sessionId, thumbs: 'up' },
          now
        }).pipe(
          Effect.provide(
            makeRatingRepoTest({
              findRateableSession: () => {
                asked += 1;
                return Effect.succeed(null);
              }
            })
          )
        )
      );
    // 36 characters of hex and dashes, but not a uuid: the database would refuse it.
    for (const id of ['-'.repeat(36), 'abc', '0193d000-0000-7000-8000-00000000000g', 12, null]) {
      expect(failureTag(await rate(id))).toBe('InvalidRatingError');
    }
    expect(asked).toBe(0);
    // A well-formed id that is nobody's visit is simply not found.
    expect(failureTag(await rate('0193d000-0000-7000-8000-0000000000ff'))).toBe(
      'RatingSessionNotFoundError'
    );
  });

  it('refuses a visit cancelled or in dispute since (the store no longer offers it)', async () => {
    // findRateableSession leaves such a session out; see sessionOverturnedSql.
    expect(
      failureTag(await run({ sessionId: session.sessionId, thumbs: 'up' }, { found: false }))
    ).toBe('RatingSessionNotFoundError');
  });

  it('answers a database failure as RatingRepoError', async () => {
    const down = () => Effect.fail(new SqlError({ cause: 'down', message: 'down' }));
    const broken = makeRatingRepoTest({
      findRateableSession: down,
      listPendingForFamily: down
    });
    expect(
      failureTag(
        await Effect.runPromiseExit(
          rateSessionProgram({
            familyUserId: 'family-1',
            body: { sessionId: session.sessionId, thumbs: 'up' },
            now
          }).pipe(Effect.provide(broken))
        )
      )
    ).toBe('RatingRepoError');
    expect(
      failureTag(
        await Effect.runPromiseExit(
          listPendingRatingsProgram('family-1', now).pipe(Effect.provide(broken))
        )
      )
    ).toBe('RatingRepoError');
  });
});

describe('rating routes: who may call them', () => {
  const asUser = (grants: ReadonlyArray<string>) =>
    Layer.mergeAll(
      makeRatingRepoTest({}),
      makeAuthServiceTest({
        getSession: () =>
          Effect.succeed({ user: { id: 'family-1' }, session: { id: 'session-1' } }),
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
        findById: () => Effect.succeed({ id: 'session-1', userId: 'family-1' } as Session)
      })
    );
  const headers = new Headers();

  it('needs rating:create to see the visits to rate', async () => {
    const allowed = await Effect.runPromiseExit(
      listPendingRatingsRouteProgram(headers, now).pipe(Effect.provide(asUser(['rating:create'])))
    );
    expect(Exit.isSuccess(allowed)).toBe(true);
    const denied = await Effect.runPromiseExit(
      listPendingRatingsRouteProgram(headers, now).pipe(Effect.provide(asUser([])))
    );
    expect(failureTag(denied)).toBe('ForbiddenError');
  });

  it('needs rating:create to rate, and then validates the body', async () => {
    const body = { sessionId: session.sessionId, thumbs: 'up' };
    const denied = await Effect.runPromiseExit(
      rateSessionRouteProgram(headers, body, now).pipe(Effect.provide(asUser([])))
    );
    expect(failureTag(denied)).toBe('ForbiddenError');
    const allowed = await Effect.runPromiseExit(
      rateSessionRouteProgram(headers, null, now).pipe(Effect.provide(asUser(['rating:create'])))
    );
    expect(failureTag(allowed)).toBe('InvalidRatingError');
  });
});

describe('listPendingRatingsProgram', () => {
  it('lists the family’s unrated visits from the last 30 days by first name', async () => {
    let since: Date | null = null;
    const result = await Effect.runPromise(
      listPendingRatingsProgram('family-1', now).pipe(
        Effect.provide(
          makeRatingRepoTest({
            listPendingForFamily: (_family, from) => {
              since = from;
              return Effect.succeed([
                {
                  ...session,
                  startsAt: new Date('2026-12-10T09:00:00Z'),
                  helperFirstName: 'Hana',
                  helperName: 'Hana Helper'
                }
              ]);
            }
          })
        )
      )
    );
    expect(since).toEqual(new Date('2026-11-11T12:00:00Z'));
    expect(result.pending[0]).toMatchObject({ helperName: 'Hana', sessionId: session.sessionId });
  });
});

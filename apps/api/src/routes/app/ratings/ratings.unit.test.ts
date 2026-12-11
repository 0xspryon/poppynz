import { makeRatingRepoTest, type RatingInput } from '@repo/db';
import { Cause, Effect, Exit, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { listPendingRatingsProgram, rateSessionProgram } from './ratings.handler';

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

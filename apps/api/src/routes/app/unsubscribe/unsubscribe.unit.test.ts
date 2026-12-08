import { SqlError } from '@effect/sql/SqlError';
import { makeOnboardingMailRepoTest } from '@repo/db';
import { Effect } from 'effect';
import { describe, expect, it } from 'vitest';
import { unsubscribeRouteProgram } from './unsubscribe.handler';

const token = '7b7f4a36-7f3f-4e0c-9f0f-0d6a3f1f9f10';

const run = (value: string, answer: Effect.Effect<boolean, SqlError>, asked: Array<string> = []) =>
  Effect.runPromise(
    unsubscribeRouteProgram(value).pipe(
      Effect.catchAll((error) => Effect.succeed(error._tag)),
      Effect.provide(
        makeOnboardingMailRepoTest({
          unsubscribe: (given) => {
            asked.push(given);
            return answer;
          }
        })
      )
    )
  );

describe('unsubscribeRouteProgram', () => {
  it('unsubscribes the owner of the token', async () => {
    const asked: Array<string> = [];
    expect(await run(token, Effect.succeed(true), asked)).toEqual({ unsubscribed: true });
    expect(asked).toEqual([token]);
  });

  it('refuses an unknown or malformed token', async () => {
    expect(await run(token, Effect.succeed(false))).toBe('UnsubscribeTokenError');
    const asked: Array<string> = [];
    expect(await run('nope', Effect.succeed(true), asked)).toBe('UnsubscribeTokenError');
    expect(asked).toEqual([]);
  });

  it('reports a database failure as one', async () => {
    const failure = Effect.fail(new SqlError({ cause: 'down', message: 'down' }));
    expect(await run(token, failure)).toBe('UnsubscribeRepoError');
  });
});

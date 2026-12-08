import type { SqlError } from '@effect/sql/SqlError';
import { OnboardingMailRepo } from '@repo/db';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import { handleNever } from '@/api/lib/effect-auth';

class UnsubscribeTokenError extends Data.TaggedError('UnsubscribeTokenError')<{}> {}
class UnsubscribeRepoError extends Data.TaggedError('UnsubscribeRepoError')<{
  cause: SqlError;
}> {}

/**
 * Stops the onboarding reminders. Public: the random token in the mail is the
 * credential, because the person may not be signed in. Also the one-click
 * target of the mail's List-Unsubscribe header, so it takes no body.
 */
export const unsubscribeRouteProgram = (token: string) =>
  Effect.gen(function* () {
    if (!Schema.is(Schema.UUID)(token)) {
      return yield* Effect.fail(new UnsubscribeTokenError());
    }
    const repo = yield* OnboardingMailRepo;
    const found = yield* repo
      .unsubscribe(token, new Date())
      .pipe(Effect.mapError((cause) => new UnsubscribeRepoError({ cause })));
    if (!found) return yield* Effect.fail(new UnsubscribeTokenError());
    return { unsubscribed: true as const };
  });

type UnsubscribeRouteError = Effect.Effect.Error<ReturnType<typeof unsubscribeRouteProgram>>;

const unsubscribeErrorToResponse = (c: HonoContext<HonoEnv>, error: UnsubscribeRouteError) => {
  switch (error._tag) {
    case 'UnsubscribeTokenError':
      return c.json(
        {
          error: {
            code: 'UNSUBSCRIBE_LINK_INVALID' as const,
            message: 'This unsubscribe link is not valid.'
          }
        },
        404
      );
    case 'UnsubscribeRepoError':
      return c.json(
        {
          error: {
            code: 'UNSUBSCRIBE_FAILED' as const,
            message: 'Unable to unsubscribe right now.'
          }
        },
        500
      );
    default:
      return handleNever(c, error);
  }
};

export async function unsubscribeHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(unsubscribeRouteProgram(c.req.param('token') ?? ''));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      return Option.isSome(failure)
        ? unsubscribeErrorToResponse(c, failure.value)
        : c.json(
            {
              error: {
                code: 'INTERNAL_SERVER_ERROR' as const,
                message: 'Unexpected server error.'
              }
            },
            500
          );
    }
  });
}

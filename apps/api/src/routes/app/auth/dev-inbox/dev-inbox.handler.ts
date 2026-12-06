import { Cause, Config, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import { handleNever } from '@/api/lib/effect-auth';
import { isDevInboxEnabled, latestDevSignInCode } from '@/api/lib/dev-sign-in-codes';
import { validateInput, requestValidationErrorToResponse } from '@/api/lib/schema-validator';

/** Outside dev the mock inbox does not exist at all. */
export class DevInboxUnavailableError extends Data.TaggedError('DevInboxUnavailableError')<{}> {}
export class DevInboxEmptyError extends Data.TaggedError('DevInboxEmptyError')<{}> {}
class DevInboxConfigError extends Data.TaggedError('DevInboxConfigError')<{}> {}

const validateQuery = validateInput(
  Schema.Struct({ email: Schema.Trim.pipe(Schema.nonEmptyString()) }),
  {
    code: 'INVALID_DEV_INBOX_QUERY',
    message: 'An email is required.'
  } as const
);

/** Raw, undefaulted ENVIRONMENT and NODE_ENV: an unset ENVIRONMENT must not
 * count as dev here (the shared environmentConfig defaults it to dev). */
const devInboxEnvConfig = Config.all({
  ENVIRONMENT: Config.option(Config.string('ENVIRONMENT')),
  NODE_ENV: Config.option(Config.string('NODE_ENV'))
});

/** The latest real sign-in code for an address — dev only (UAT #32, B10). */
export const latestDevSignInCodeRouteProgram = (query: Record<string, string | undefined>) =>
  Effect.gen(function* () {
    const env = yield* devInboxEnvConfig.pipe(Effect.mapError(() => new DevInboxConfigError()));
    const enabled = isDevInboxEnabled({
      ENVIRONMENT: Option.getOrUndefined(env.ENVIRONMENT),
      NODE_ENV: Option.getOrUndefined(env.NODE_ENV)
    });
    if (!enabled) {
      return yield* Effect.fail(new DevInboxUnavailableError());
    }
    const input = yield* validateQuery(query);
    const entry = latestDevSignInCode(input.email);
    if (!entry) {
      return yield* Effect.fail(new DevInboxEmptyError());
    }
    return { code: entry.code, link: entry.link, sentAt: entry.sentAt.toISOString() };
  });

type DevInboxError = Effect.Effect.Error<ReturnType<typeof latestDevSignInCodeRouteProgram>>;

const errorToResponse = (c: HonoContext<HonoEnv>, error: DevInboxError) => {
  switch (error._tag) {
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'DevInboxUnavailableError':
    case 'DevInboxConfigError':
      return c.json({ error: { code: 'NOT_FOUND' as const, message: 'Not found.' } }, 404);
    case 'DevInboxEmptyError':
      return c.json(
        {
          error: {
            code: 'DEV_INBOX_EMPTY' as const,
            message: 'No sign-in code has been sent to that address since the API started.'
          }
        },
        404
      );
    default:
      return handleNever(c, error);
  }
};

export async function latestDevSignInCodeHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(
    latestDevSignInCodeRouteProgram({ email: c.req.query('email') })
  );
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) return errorToResponse(c, failure.value);
      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });
}

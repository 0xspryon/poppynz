import { Cause, Context, Data, Effect, Exit, Layer, Option } from 'effect';
import { isAPIError } from 'better-auth/api';
import type { HonoContext, HonoEnv } from '../../../../app-env';
import { auth } from '../../../../lib/auth';
import { trustedUiOrigins } from '../../../../lib/ui-origin';
import { handleNever } from '@/api/lib/effect-auth';
import { parseJsonBody, requestValidationErrorToResponse } from '@/api/lib/schema-validator';
import {
  validateVerifyCodeInput,
  verifyCodeValidationError,
  type VerifyCodeInput
} from './verify-code.validator';

/** Wrong code (or none pending for this email): the person can try again. */
export class VerifyCodeInvalidError extends Data.TaggedError('VerifyCodeInvalidError')<{}> {}
/** The code is older than its validity window. */
export class VerifyCodeExpiredError extends Data.TaggedError('VerifyCodeExpiredError')<{}> {}
/** Too many wrong guesses: the code is spent, a new one is needed. */
export class VerifyCodeTooManyAttemptsError extends Data.TaggedError(
  'VerifyCodeTooManyAttemptsError'
)<{}> {}
/** An admin banned this account: no session is opened. */
export class VerifyCodeBannedError extends Data.TaggedError('VerifyCodeBannedError')<{}> {}
/** Not a JSON request from one of our UIs. This route sets the session
 * cookie, so a cross-site form must not be able to sign someone in. */
export class VerifyCodeCrossSiteError extends Data.TaggedError('VerifyCodeCrossSiteError')<{}> {}
/** Anything else that stopped the sign-in (user creation, session, db). */
export class VerifyCodeAuthError extends Data.TaggedError('VerifyCodeAuthError')<{
  cause: unknown;
}> {}

export type VerifyCodeFailure =
  | VerifyCodeInvalidError
  | VerifyCodeExpiredError
  | VerifyCodeTooManyAttemptsError
  | VerifyCodeBannedError
  | VerifyCodeAuthError;

export class VerifyCodeService extends Context.Tag(
  '@api/routes/auth/verify-code/VerifyCodeService'
)<
  VerifyCodeService,
  {
    /** Spends the code and opens a session; yields the session's Set-Cookie
     * values for the response. */
    verifyCode: (input: {
      email: string;
      code: string;
      headers: Headers;
    }) => Effect.Effect<{ setCookies: ReadonlyArray<string> }, VerifyCodeFailure>;
  }
>() {}

/** Translates better-auth's email-OTP error codes into route errors. */
export const toVerifyCodeFailure = (cause: unknown): VerifyCodeFailure => {
  const code = isAPIError(cause) ? (cause.body as { code?: unknown } | undefined)?.code : undefined;
  switch (code) {
    case 'INVALID_OTP':
      return new VerifyCodeInvalidError();
    case 'OTP_EXPIRED':
      return new VerifyCodeExpiredError();
    case 'TOO_MANY_ATTEMPTS':
      return new VerifyCodeTooManyAttemptsError();
    case 'BANNED_USER':
      return new VerifyCodeBannedError();
    default:
      return new VerifyCodeAuthError({ cause });
  }
};

export const VerifyCodeServiceLive = Layer.succeed(VerifyCodeService, {
  verifyCode: ({ email, code, headers }) =>
    Effect.tryPromise({
      try: async () => {
        // A first-time code creates the account here; the sign-up intent
        // recorded when the code was requested gives it its role.
        const { headers: responseHeaders } = await auth.api.signInEmailOTP({
          body: { email, otp: code },
          headers,
          returnHeaders: true
        });
        return { setCookies: responseHeaders.getSetCookie() };
      },
      catch: toVerifyCodeFailure
    })
});

export const makeVerifyCodeServiceTest = (implementation: Context.Tag.Service<VerifyCodeService>) =>
  Layer.succeed(VerifyCodeService, implementation);

export const verifyCodeProgram = (input: VerifyCodeInput, headers: Headers) =>
  Effect.gen(function* () {
    const service = yield* VerifyCodeService;
    return yield* service.verifyCode({ email: input.email, code: input.code, headers });
  });

/**
 * A cross-site page can post a form here (as text/plain, which needs no
 * CORS preflight) but cannot send application/json. A browser also names
 * the page's origin, which must then be one of our UIs.
 */
export const ensureSameSiteRequest = (
  headers: Headers,
  trustedOrigins: ReadonlyArray<string> = trustedUiOrigins
) => {
  const contentType = headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
  const origin = headers.get('origin');
  return contentType === 'application/json' &&
    (origin === null || trustedOrigins.includes(origin.replace(/\/$/, '')))
    ? Effect.void
    : Effect.fail(new VerifyCodeCrossSiteError());
};

/** The route after body parsing: origin check, validation, then the code. */
export const verifyCodeRouteProgram = (
  rawBody: unknown,
  headers: Headers,
  trustedOrigins: ReadonlyArray<string> = trustedUiOrigins
) =>
  Effect.gen(function* () {
    yield* ensureSameSiteRequest(headers, trustedOrigins);
    const input = yield* validateVerifyCodeInput(rawBody);
    return yield* verifyCodeProgram(input, headers);
  });

// Body parsing fails with the same RequestValidationError as validation.
type VerifyCodeRouteError = Effect.Effect.Error<ReturnType<typeof verifyCodeRouteProgram>>;

const errorToResponse = (c: HonoContext<HonoEnv>, error: VerifyCodeRouteError) => {
  switch (error._tag) {
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'VerifyCodeInvalidError':
      return c.json(
        { error: { code: 'INVALID_CODE' as const, message: 'That code is not right.' } },
        400
      );
    case 'VerifyCodeExpiredError':
      return c.json(
        { error: { code: 'CODE_EXPIRED' as const, message: 'That code has expired.' } },
        400
      );
    case 'VerifyCodeTooManyAttemptsError':
      return c.json(
        {
          error: {
            code: 'TOO_MANY_ATTEMPTS' as const,
            message: 'Too many wrong codes. Request a new one.'
          }
        },
        403
      );
    case 'VerifyCodeBannedError':
      return c.json(
        {
          error: {
            code: 'ACCOUNT_SUSPENDED' as const,
            message: 'This account is suspended.'
          }
        },
        403
      );
    case 'VerifyCodeCrossSiteError':
      return c.json(
        { error: { code: 'CROSS_SITE_REQUEST' as const, message: 'Request not allowed.' } },
        403
      );
    case 'VerifyCodeAuthError':
      return c.json(
        { error: { code: 'VERIFY_CODE_FAILED' as const, message: 'Unable to sign in.' } },
        500
      );
    default:
      return handleNever(c, error);
  }
};

export async function verifyCodeHandler(c: HonoContext<HonoEnv>) {
  const headers = c.req.raw.headers;
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(
    Effect.gen(function* () {
      const rawBody = yield* parseJsonBody(c, verifyCodeValidationError);
      return yield* verifyCodeRouteProgram(rawBody, headers);
    })
  );

  return Exit.match(exit, {
    onSuccess: ({ setCookies }) => {
      for (const cookie of setCookies) c.header('Set-Cookie', cookie, { append: true });
      return c.json({ ok: true as const });
    },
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

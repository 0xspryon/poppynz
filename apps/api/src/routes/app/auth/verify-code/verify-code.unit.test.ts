import { APIError } from 'better-auth/api';
import { Cause, Effect, Exit, Option } from 'effect';
import { describe, expect, it, vi } from 'vitest';
import {
  ensureSameSiteRequest,
  makeVerifyCodeServiceTest,
  toVerifyCodeFailure,
  VerifyCodeAuthError,
  VerifyCodeBannedError,
  VerifyCodeCrossSiteError,
  VerifyCodeExpiredError,
  VerifyCodeInvalidError,
  verifyCodeRouteProgram,
  VerifyCodeTooManyAttemptsError,
  type VerifyCodeFailure
} from './verify-code.handler';

const getFailure = <E>(exit: Exit.Exit<unknown, E>) => {
  if (!Exit.isFailure(exit)) throw new Error('Expected effect to fail');
  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) throw new Error('Expected typed failure');
  return failure.value;
};

const UI_ORIGIN = 'https://app.test';
const headers = new Headers({ origin: UI_ORIGIN, 'content-type': 'application/json' });

const run = (
  body: unknown,
  verifyCode: (input: {
    email: string;
    code: string;
    headers: Headers;
  }) => Effect.Effect<{ setCookies: ReadonlyArray<string> }, VerifyCodeFailure>,
  requestHeaders: Headers = headers
) =>
  Effect.runPromiseExit(
    verifyCodeRouteProgram(body, requestHeaders, [UI_ORIGIN]).pipe(
      Effect.provide(makeVerifyCodeServiceTest({ verifyCode }))
    )
  );

describe('verifyCodeRouteProgram', () => {
  it('normalizes the input and returns the session cookies', async () => {
    const verifyCode = vi.fn(() => Effect.succeed({ setCookies: ['session=abc'] }));

    const exit = await run({ email: ' User@Example.com ', code: ' 123 456 ' }, verifyCode);

    expect(exit).toEqual(Exit.succeed({ setCookies: ['session=abc'] }));
    expect(verifyCode).toHaveBeenCalledWith({
      email: 'user@example.com',
      code: '123456',
      headers
    });
  });

  it.each([
    ['a missing body', undefined],
    ['a bad email', { email: 'nope', code: '123456' }],
    ['a short code', { email: 'user@example.com', code: '12345' }],
    ['a non-numeric code', { email: 'user@example.com', code: '12a456' }],
    ['a missing code', { email: 'user@example.com' }]
  ])('rejects %s without checking a code', async (_, body) => {
    const verifyCode = vi.fn(() => Effect.succeed({ setCookies: [] }));

    const failure = getFailure(await run(body, verifyCode));

    expect(failure).toMatchObject({
      _tag: 'RequestValidationError',
      code: 'INVALID_VERIFY_CODE_INPUT'
    });
    expect(verifyCode).not.toHaveBeenCalled();
  });

  it.each([
    new VerifyCodeInvalidError(),
    new VerifyCodeExpiredError(),
    new VerifyCodeTooManyAttemptsError(),
    new VerifyCodeAuthError({ cause: new Error('db down') })
  ])('passes the %s failure through', async (error) => {
    const failure = getFailure(
      await run({ email: 'user@example.com', code: '123456' }, () => Effect.fail(error))
    );

    expect(failure).toBe(error);
  });
});

describe('cross-site requests', () => {
  it.each([
    ['a form post (text/plain)', { origin: UI_ORIGIN, 'content-type': 'text/plain' }],
    ['no content type', { origin: UI_ORIGIN }],
    ['another site', { origin: 'https://evil.test', 'content-type': 'application/json' }]
  ])('rejects %s without checking a code', async (_, init) => {
    const verifyCode = vi.fn(() => Effect.succeed({ setCookies: ['session=abc'] }));

    const exit = await run(
      { email: 'user@example.com', code: '123456' },
      verifyCode,
      new Headers(init)
    );

    expect(getFailure(exit)).toBeInstanceOf(VerifyCodeCrossSiteError);
    expect(verifyCode).not.toHaveBeenCalled();
  });

  it('accepts JSON with a charset, and requests that name no origin', async () => {
    const trusted = [UI_ORIGIN];
    await expect(
      Effect.runPromise(
        ensureSameSiteRequest(
          new Headers({ origin: UI_ORIGIN, 'content-type': 'application/json; charset=utf-8' }),
          trusted
        )
      )
    ).resolves.toBeUndefined();
    await expect(
      Effect.runPromise(
        ensureSameSiteRequest(new Headers({ 'content-type': 'application/json' }), trusted)
      )
    ).resolves.toBeUndefined();
  });
});

describe('toVerifyCodeFailure', () => {
  const apiError = (status: 'BAD_REQUEST' | 'FORBIDDEN', code: string) =>
    new APIError(status, { code, message: code });

  it('translates better-auth email-OTP error codes', () => {
    expect(toVerifyCodeFailure(apiError('BAD_REQUEST', 'INVALID_OTP'))).toBeInstanceOf(
      VerifyCodeInvalidError
    );
    expect(toVerifyCodeFailure(apiError('BAD_REQUEST', 'OTP_EXPIRED'))).toBeInstanceOf(
      VerifyCodeExpiredError
    );
    expect(toVerifyCodeFailure(apiError('FORBIDDEN', 'TOO_MANY_ATTEMPTS'))).toBeInstanceOf(
      VerifyCodeTooManyAttemptsError
    );
    expect(toVerifyCodeFailure(apiError('FORBIDDEN', 'BANNED_USER'))).toBeInstanceOf(
      VerifyCodeBannedError
    );
  });

  it('keeps anything else as a sign-in failure with its cause', () => {
    const unknownApiError = apiError('BAD_REQUEST', 'FAILED_TO_CREATE_USER');
    const thrown = new Error('db down');

    expect(toVerifyCodeFailure(unknownApiError)).toEqual(
      new VerifyCodeAuthError({ cause: unknownApiError })
    );
    expect(toVerifyCodeFailure(thrown)).toEqual(new VerifyCodeAuthError({ cause: thrown }));
  });
});

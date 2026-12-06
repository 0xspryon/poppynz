import { Effect, Layer, ManagedRuntime } from 'effect';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../../../index';
import { makeAuthServiceTest } from '../../../../lib/effect-auth';
import { trustedUiOrigins } from '../../../../lib/ui-origin';
import {
  makeVerifyCodeServiceTest,
  VerifyCodeAuthError,
  VerifyCodeBannedError,
  VerifyCodeExpiredError,
  VerifyCodeInvalidError,
  VerifyCodeTooManyAttemptsError,
  type VerifyCodeFailure
} from './verify-code.handler';

const makeApp = (
  verifyCode: () => Effect.Effect<{ setCookies: ReadonlyArray<string> }, VerifyCodeFailure>
) =>
  createApp(
    ManagedRuntime.make(
      Layer.mergeAll(
        makeVerifyCodeServiceTest({ verifyCode }),
        makeAuthServiceTest({
          getSession: () => Effect.succeed(null),
          userHasPermission: () => Effect.succeed(false)
        })
      )
    )
  );

const post = (
  app: ReturnType<typeof createApp>,
  body: unknown,
  headers: Record<string, string> = {
    'content-type': 'application/json',
    origin: trustedUiOrigins[0] ?? ''
  }
) =>
  app.request('/api/v1/auth/verify-code', {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });

const valid = { email: 'user@example.com', code: '123456' };

describe('POST /auth/verify-code', () => {
  it('signs in and passes every session cookie on to the browser', async () => {
    const app = makeApp(() =>
      Effect.succeed({
        setCookies: ['better-auth.session_token=abc; Path=/; HttpOnly', 'other=1; Path=/']
      })
    );

    const response = await post(app, valid);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers.getSetCookie()).toEqual([
      'better-auth.session_token=abc; Path=/; HttpOnly',
      'other=1; Path=/'
    ]);
  });

  it.each([
    [new VerifyCodeInvalidError(), 400, 'INVALID_CODE'],
    [new VerifyCodeExpiredError(), 400, 'CODE_EXPIRED'],
    [new VerifyCodeTooManyAttemptsError(), 403, 'TOO_MANY_ATTEMPTS'],
    [new VerifyCodeBannedError(), 403, 'ACCOUNT_SUSPENDED'],
    [new VerifyCodeAuthError({ cause: new Error('db down') }), 500, 'VERIFY_CODE_FAILED']
  ])('maps %s to %i %s without setting cookies', async (error, status, code) => {
    const response = await post(
      makeApp(() => Effect.fail(error)),
      valid
    );

    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it.each([
    ['invalid JSON', '{'],
    ['a bad code', { email: 'user@example.com', code: 'abc' }]
  ])('rejects %s', async (_, body) => {
    const response = await post(
      makeApp(() => Effect.die('not reached')),
      body
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: { code: 'INVALID_VERIFY_CODE_INPUT' }
    });
  });
});

describe('POST /auth/verify-code from another site', () => {
  it('refuses a cross-site form post without signing anyone in', async () => {
    const response = await post(
      makeApp(() => Effect.succeed({ setCookies: ['better-auth.session_token=abc; Path=/'] })),
      valid,
      { 'content-type': 'text/plain', origin: 'https://evil.test' }
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: 'CROSS_SITE_REQUEST' } });
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

describe('GET /api/auth/magic-link/verify (links mailed before codes)', () => {
  it('sends old links to the sign-in page instead of signing anyone in', async () => {
    const response = await makeApp(() => Effect.die('not reached')).request(
      '/api/auth/magic-link/verify?token=old&callbackURL=https%3A%2F%2Fapp.test%2F'
    );

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toMatch(/\/auth\/sign-in\?link=retired$/);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

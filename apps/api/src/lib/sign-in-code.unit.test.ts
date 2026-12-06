import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { emailOTP } from 'better-auth/plugins';
import { describe, expect, it } from 'vitest';
import {
  disabledAuthPaths,
  SIGN_IN_CODE_TTL_SECONDS,
  signInCodeLink,
  signInCodeOptions
} from './sign-in-code';

/** A real better-auth instance with our emailOTP settings and an in-memory
 * database, capturing every code it would mail. */
const makeAuth = () => {
  const sent: Array<{ email: string; otp: string }> = [];
  const db = { user: [], session: [], account: [], verification: [] };
  const auth = betterAuth({
    baseURL: 'http://localhost:3000',
    secret: 'test-secret-'.repeat(4),
    trustedOrigins: ['http://localhost:5173'],
    disabledPaths: [...disabledAuthPaths],
    database: memoryAdapter(db),
    plugins: [
      emailOTP({
        ...signInCodeOptions,
        sendVerificationOTP: async ({ email, otp }) => {
          sent.push({ email, otp });
        }
      })
    ]
  });
  const sendCode = (email: string) =>
    auth.api.sendVerificationOTP({ body: { email, type: 'sign-in' }, headers: new Headers() });
  const verify = (email: string, otp: string) =>
    auth.api.signInEmailOTP({ body: { email, otp }, headers: new Headers() }).then(
      () => 'ok' as const,
      (error: { body?: { code?: string } }) => error.body?.code ?? 'unknown'
    );
  return { auth, sent, db, sendCode, verify };
};

/** Some 6-digit code other than `code`. */
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

describe('sign-in code settings', () => {
  it('lasts 15 minutes', () => {
    expect(SIGN_IN_CODE_TTL_SECONDS).toBe(15 * 60);
  });

  it('signs in once with the mailed code, never twice', async () => {
    const { sent, sendCode, verify } = makeAuth();
    await sendCode('kay@example.com');

    expect(sent).toHaveLength(1);
    expect(sent[0]?.otp).toMatch(/^\d{6}$/);
    expect(await verify('kay@example.com', sent[0]!.otp)).toBe('ok');
    expect(await verify('kay@example.com', sent[0]!.otp)).toBe('INVALID_OTP');
  });

  it('stores the code hashed, not as sent', async () => {
    const { sent, db, sendCode } = makeAuth();
    await sendCode('kay@example.com');

    const stored = (db.verification as Array<{ value: string }>).map((row) => row.value);
    expect(stored).toHaveLength(1);
    expect(stored[0]).not.toContain(sent[0]!.otp);
  });

  it('accepts only the newest code after a resend', async () => {
    const { sent, sendCode, verify } = makeAuth();
    await sendCode('kay@example.com');
    await sendCode('kay@example.com');
    const [first, second] = sent.map((mail) => mail.otp);

    if (first !== second) {
      expect(await verify('kay@example.com', first!)).toBe('INVALID_OTP');
    }
    expect(await verify('kay@example.com', second!)).toBe('ok');
  });

  it('spends the code after three wrong guesses', async () => {
    const { sent, sendCode, verify } = makeAuth();
    await sendCode('kay@example.com');
    const code = sent[0]!.otp;

    for (let attempt = 0; attempt < 3; attempt++) {
      expect(await verify('kay@example.com', wrong(code))).toBe('INVALID_OTP');
    }
    expect(await verify('kay@example.com', code)).toBe('TOO_MANY_ATTEMPTS');
  });

  it('closes the email-OTP endpoints over HTTP', async () => {
    const { auth, sent } = makeAuth();
    for (const path of disabledAuthPaths) {
      const response = await auth.handler(
        new Request(`http://localhost:3000/api/auth${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
          body: JSON.stringify({ email: 'kay@example.com', type: 'sign-in', otp: '123456' })
        })
      );
      expect(response.status, path).toBe(404);
    }
    expect(sent).toEqual([]);
  });

  it('puts the email and code in the link fragment, never the query', () => {
    const link = new URL(signInCodeLink('https://app.test', 'kay+1@example.com', '012345'));

    expect(link.origin + link.pathname).toBe('https://app.test/auth/check-email');
    expect(link.search).toBe('');
    const fragment = new URLSearchParams(link.hash.slice(1));
    expect(fragment.get('email')).toBe('kay+1@example.com');
    expect(fragment.get('code')).toBe('012345');
  });
});

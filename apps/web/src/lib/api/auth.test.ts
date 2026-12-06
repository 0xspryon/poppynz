// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	clearPendingAuth,
	getPendingAuth,
	requestSignInCode,
	requestSignUpCode,
	resendSignInCode,
	verifyCode,
	type SignInCodeError
} from './auth';
import { matchError, type UnexpectedError } from './client';

describe('requestSignUpCode / requestSignInCode', () => {
	const okResponse = () =>
		new Response(JSON.stringify({ ok: true }), {
			status: 200,
			headers: { 'content-type': 'application/json' }
		});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('posts sign-ups to the sign-up endpoint with email and role', async () => {
		const fetchMock = vi.fn().mockResolvedValue(okResponse());
		vi.stubGlobal('fetch', fetchMock);

		const result = await requestSignUpCode({
			email: 'jane@example.com',
			role: 'service-provider'
		});

		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(String(url)).toBe('/api/v1/auth/sign-up');
		expect(init.method).toBe('POST');
		expect(JSON.parse(String(init.body))).toEqual({
			email: 'jane@example.com',
			role: 'service-provider'
		});
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.data).toMatchObject({
				email: 'jane@example.com',
				role: 'service-provider',
				intent: 'sign-up'
			});
		}
	});

	it('posts sign-ins to the sign-in endpoint with only the email', async () => {
		const fetchMock = vi.fn().mockResolvedValue(okResponse());
		vi.stubGlobal('fetch', fetchMock);

		const result = await requestSignInCode({ email: 'jane@example.com' });

		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(String(url)).toBe('/api/v1/auth/sign-in');
		expect(JSON.parse(String(init.body))).toEqual({ email: 'jane@example.com' });
		expect(result.ok).toBe(true);
	});

	it('returns the typed error code from an API error response', async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					error: { code: 'USER_NOT_FOUND', message: 'No account exists for this email.' }
				}),
				{ status: 404, headers: { 'content-type': 'application/json' } }
			)
		);
		vi.stubGlobal('fetch', fetchMock);

		const result = await requestSignInCode({ email: 'jane@example.com' });

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.code).toBe('USER_NOT_FOUND');
		}
	});

	it('returns UNEXPECTED with null status when the request cannot be sent', async () => {
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

		const result = await requestSignInCode({ email: 'jane@example.com' });

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error).toEqual({
				code: 'UNEXPECTED',
				message: 'The request could not be sent.',
				status: null
			});
		}
	});

	it('returns UNEXPECTED with the status for a non-JSON error response', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn().mockResolvedValue(new Response('<html>Bad Gateway</html>', { status: 502 }))
		);

		const result = await requestSignInCode({ email: 'jane@example.com' });

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.error.code).toBe('UNEXPECTED');
			if (result.error.code === 'UNEXPECTED') {
				expect(result.error.status).toBe(502);
			}
		}
	});
});

describe('matchError', () => {
	type TestError = { code: 'A'; message: string } | UnexpectedError;

	it('dispatches to the handler for the error code', () => {
		// widen to the full union so matchError demands handlers for every code
		const error = { code: 'A', message: 'a' } as TestError;
		const out = matchError(error, {
			A: (e) => `handled:${e.message}`,
			UNEXPECTED: () => 'unexpected'
		});
		expect(out).toBe('handled:a');
	});

	it('falls back to UNEXPECTED for codes outside the typed contract', () => {
		const drifted = { code: 'BRAND_NEW_CODE', message: 'x' } as unknown as TestError;
		const out = matchError(drifted, {
			A: () => 'a',
			UNEXPECTED: () => 'unexpected'
		});
		expect(out).toBe('unexpected');
	});

	it('requires a handler for every code in the union (compile-time guarantee)', () => {
		const error = { code: 'UNEXPECTED', message: '', status: null } as SignInCodeError;
		const out = matchError(
			error,
			// @ts-expect-error — USER_NOT_FOUND is deliberately missing; if this stops
			// being a compile error, the exhaustiveness guarantee has regressed.
			{
				INVALID_SIGNIN_INPUT: () => 'x',
				SIGNIN_USER_LOOKUP_FAILED: () => 'x',
				SIGNIN_CODE_FAILED: () => 'x',
				INTERNAL_SERVER_ERROR: () => 'x',
				UNEXPECTED: () => 'x'
			}
		);
		expect(out).toBe('x');
	});
});

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});

describe('verifyCode', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		clearPendingAuth();
		localStorage.clear();
	});

	it('posts the code, then reads the fresh session for its role', async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(json({ ok: true }))
			.mockResolvedValueOnce(
				json({
					user: { email: 'jane@example.com', role: 'family' },
					session: { impersonatedBy: null, expiresAt: '2027-01-01T00:00:00.000Z' }
				})
			);
		vi.stubGlobal('fetch', fetchMock);

		const result = await verifyCode({ email: 'jane@example.com', code: '123456' });

		expect(result).toEqual({ ok: true, data: { role: 'family' } });
		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(String(url)).toBe('/api/v1/auth/verify-code');
		expect(JSON.parse(String(init.body))).toEqual({ email: 'jane@example.com', code: '123456' });
		expect(String(fetchMock.mock.calls[1]![0])).toBe('/api/auth/get-session');
		expect(getPendingAuth()).toBeNull();
	});

	it('returns the typed error and keeps the pending request on a wrong code', async () => {
		const fetchMock = vi.fn().mockResolvedValueOnce(json({ ok: true }));
		vi.stubGlobal('fetch', fetchMock);
		await requestSignInCode({ email: 'jane@example.com' });
		fetchMock.mockResolvedValueOnce(
			json({ error: { code: 'INVALID_CODE', message: 'That code is not right.' } }, 400)
		);

		const result = await verifyCode({ email: 'jane@example.com', code: '000000' });

		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error.code).toBe('INVALID_CODE');
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(getPendingAuth()?.email).toBe('jane@example.com');
	});
});

describe('resendSignInCode', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		clearPendingAuth();
	});

	it('resends the pending sign-up with its role', async () => {
		const fetchMock = vi.fn().mockResolvedValue(json({ ok: true }));
		vi.stubGlobal('fetch', fetchMock);
		await requestSignUpCode({ email: 'jane@example.com', role: 'family' });

		await resendSignInCode('jane@example.com');

		const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit];
		expect(String(url)).toBe('/api/v1/auth/sign-up');
		expect(JSON.parse(String(init.body))).toEqual({ email: 'jane@example.com', role: 'family' });
	});

	it('sends a sign-in code when only the email is known (opened from the mail)', async () => {
		const fetchMock = vi.fn().mockResolvedValue(json({ ok: true }));
		vi.stubGlobal('fetch', fetchMock);

		await resendSignInCode('jane@example.com');

		const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(String(url)).toBe('/api/v1/auth/sign-in');
		expect(JSON.parse(String(init.body))).toEqual({ email: 'jane@example.com' });
	});

	it('has nothing to send without an email', async () => {
		vi.stubGlobal('fetch', vi.fn());

		await expect(resendSignInCode()).resolves.toBeNull();
	});
});

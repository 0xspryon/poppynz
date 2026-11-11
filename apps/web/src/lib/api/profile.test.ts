// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ browser: true }));

import { fetchSession, getSession, takeLapsedImpersonation } from './profile';

const json = (body: unknown) =>
	new Response(JSON.stringify(body), {
		status: 200,
		headers: { 'content-type': 'application/json' }
	});

const cache = (session: Record<string, unknown>) =>
	localStorage.setItem('poppynz:session', JSON.stringify(session));

const impersonated = {
	email: 'accountant@example.test',
	role: 'accountant',
	impersonatedBy: 'admin-1',
	sessionExpiresAt: '2026-11-11T15:00:00.000Z'
};

let replace: ReturnType<typeof vi.fn>;

beforeEach(() => {
	replace = vi.fn();
	vi.stubGlobal('location', { ...window.location, replace });
});

afterEach(() => {
	vi.unstubAllGlobals();
	localStorage.clear();
	sessionStorage.clear();
});

describe('fetchSession when an impersonation has run out', () => {
	it('switches back to the parked admin session and lands on the users list', async () => {
		cache(impersonated);
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(json(null))
			.mockResolvedValueOnce(json({ restored: true }));
		vi.stubGlobal('fetch', fetchMock);

		void fetchSession();
		await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/admin/users'));

		expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/auth/admin/restore-admin-session');
		expect((fetchMock.mock.calls[1]?.[1] as RequestInit).method).toBe('POST');
		expect(takeLapsedImpersonation()).toBe('accountant@example.test');
		expect(takeLapsedImpersonation()).toBeNull();
	});

	it('signs out as before when there is no admin session to restore', async () => {
		cache(impersonated);
		vi.stubGlobal(
			'fetch',
			vi
				.fn()
				.mockResolvedValueOnce(json(null))
				.mockResolvedValueOnce(json({ restored: false, reason: 'ParkedSessionGone' }))
		);

		expect(await fetchSession()).toBeNull();
		expect(replace).not.toHaveBeenCalled();
		expect(getSession()).toBeNull();
	});

	it('never tries to restore after an ordinary session ends', async () => {
		cache({ ...impersonated, impersonatedBy: null });
		const fetchMock = vi.fn().mockResolvedValueOnce(json(null));
		vi.stubGlobal('fetch', fetchMock);

		expect(await fetchSession()).toBeNull();
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});
});

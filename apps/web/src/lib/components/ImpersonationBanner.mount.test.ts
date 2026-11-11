// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { fetchSession, stopImpersonating } = vi.hoisted(() => ({
	fetchSession: vi.fn(),
	stopImpersonating: vi.fn()
}));

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/api/profile', () => ({ fetchSession }));
vi.mock('$lib/api/admin-users', () => ({ stopImpersonating }));

import ImpersonationBanner from './ImpersonationBanner.svelte';

const session = (expiresInMs: number) => ({
	email: 'accountant@example.test',
	role: 'accountant' as const,
	impersonatedBy: 'admin-1',
	sessionExpiresAt: new Date(Date.now() + expiresInMs).toISOString()
});

afterEach(() => {
	vi.useRealTimers();
	vi.clearAllMocks();
	document.body.innerHTML = '';
});

describe('ImpersonationBanner', () => {
	it('re-reads the session at 0:00 so the admin is switched back', () => {
		vi.useFakeTimers();
		fetchSession.mockResolvedValue(null);
		const app = mount(ImpersonationBanner, {
			target: document.body,
			props: { session: session(2_000) }
		});
		flushSync();
		expect(fetchSession).not.toHaveBeenCalled();

		vi.advanceTimersByTime(2_000);
		flushSync();
		expect(fetchSession).toHaveBeenCalledTimes(1);

		// Still impersonated by the server's clock: try again shortly.
		vi.advanceTimersByTime(5_000);
		expect(fetchSession).toHaveBeenCalledTimes(2);
		unmount(app);
	});

	it('leaves the session alone while time is left', () => {
		vi.useFakeTimers();
		const app = mount(ImpersonationBanner, {
			target: document.body,
			props: { session: session(60 * 60_000) }
		});
		vi.advanceTimersByTime(10_000);
		flushSync();
		expect(fetchSession).not.toHaveBeenCalled();
		expect(document.body.textContent).toContain('left');
		unmount(app);
	});
});

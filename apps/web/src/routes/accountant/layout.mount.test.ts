// @vitest-environment jsdom
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { fetchSession, getSession, getAccountantAccess, stopImpersonating, goto } = vi.hoisted(
	() => ({
		fetchSession: vi.fn(),
		getSession: vi.fn(),
		getAccountantAccess: vi.fn(),
		stopImpersonating: vi.fn(),
		goto: vi.fn()
	})
);

vi.mock('$app/navigation', () => ({ goto, afterNavigate: vi.fn() }));
vi.mock('$lib/api/profile', () => ({ fetchSession, getSession }));
vi.mock('$lib/api/accountant', () => ({ getAccountantAccess }));
vi.mock('$lib/api/admin-users', () => ({ stopImpersonating }));
vi.mock('$lib/locale-sync', () => ({ syncLocaleWithProfile: vi.fn() }));

import AccountantLayout from './+layout.svelte';

// jsdom has no ResizeObserver; the bar's bind:clientHeight needs one.
globalThis.ResizeObserver ??= class {
	observe() {}
	unobserve() {}
	disconnect() {}
} as unknown as typeof ResizeObserver;

const settle = async () => {
	for (let i = 0; i < 6; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};

const access = {
	taxRead: true,
	taxReport: true,
	reimbursementsRead: false,
	reconciliationRead: false,
	refundQueue: false,
	cardDisputeFinance: false
};

const accountantSession = (impersonatedBy: string | null) => ({
	email: 'accountant@example.test',
	role: 'accountant' as const,
	impersonatedBy,
	sessionExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString()
});

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));

const stopButton = () =>
	[...document.querySelectorAll<HTMLButtonElement>('button')].find(
		(button) => button.textContent?.trim() === 'Stop impersonating'
	);

afterEach(() => {
	vi.clearAllMocks();
	document.body.innerHTML = '';
});

describe('accountant layout', () => {
	it('shows the impersonation bar and its stop button while an admin drives the session', async () => {
		const session = accountantSession('admin-1');
		getSession.mockReturnValue(session);
		fetchSession.mockResolvedValue(session);
		getAccountantAccess.mockResolvedValue({ ok: true, data: access });
		const app = mount(AccountantLayout, { target: document.body, props: { children } });
		await settle();
		const text = document.body.textContent ?? '';
		const stop = stopButton();
		unmount(app);

		expect(text).toContain('accountant@example.test');
		expect(text).toContain('via admin (impersonated)');
		expect(stop).toBeDefined();
	});

	it('shows no impersonation bar for the accountant signed in as themselves', async () => {
		const session = accountantSession(null);
		getSession.mockReturnValue(session);
		fetchSession.mockResolvedValue(session);
		getAccountantAccess.mockResolvedValue({ ok: true, data: access });
		const app = mount(AccountantLayout, { target: document.body, props: { children } });
		await settle();
		const text = document.body.textContent ?? '';
		const stop = stopButton();
		unmount(app);

		expect(text).toContain('page');
		expect(stop).toBeUndefined();
		expect(text).not.toContain('via admin (impersonated)');
	});
});

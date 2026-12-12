// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	getGift: vi.fn(),
	shareGiftNeeds: vi.fn(),
	confirmGift: vi.fn(),
	toastError: vi.fn()
}));

vi.mock('$lib/api/gift-pledges', () => ({ ...api, GIFT_NEEDS: ['childcare', 'meals'] }));
vi.mock('$lib/toast.svelte', () => ({
	toast: { success: vi.fn(), error: api.toastError, info: vi.fn() }
}));
vi.mock('$app/state', () => ({ page: { params: { token: 'token-1' } } }));
vi.mock('$lib/components/GiftShell.svelte', async () => ({
	default: (await import('./gift-shell.test.svelte')).default
}));

import ConfirmPage from './confirm/[token]/+page.svelte';
import GiftPage from './[token]/+page.svelte';

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const settle = async () => {
	for (let i = 0; i < 6; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};
const has = (testId: string) => document.querySelector(`[data-testid="${testId}"]`) !== null;

const gift = {
	giverName: 'Priya',
	recipientName: 'Dana',
	amountCents: 10_000,
	occasion: 'new_baby',
	design: 'magenta',
	message: '<b>Rest up!</b>',
	needsShared: false
};
const failure = (code: string) => ({ ok: false, error: { code, message: code } });

let page: ReturnType<typeof mount> | undefined;
const open = async (component: typeof GiftPage) => {
	page = mount(component, { target: document.body });
	await settle();
};

afterEach(() => {
	if (page) void unmount(page);
	page = undefined;
	vi.clearAllMocks();
	document.body.innerHTML = '';
});

describe("the recipient's gift page", () => {
	it("shows the certificate with the giver's message as plain text", async () => {
		api.getGift.mockResolvedValue({ ok: true, data: gift });
		await open(GiftPage);
		expect(has('gift-certificate')).toBe(true);
		expect(text()).toContain('<b>Rest up!</b>');
		expect(document.querySelector('[data-testid="gift-certificate"] b')).toBeNull();
	});

	it('says an unknown link is not valid', async () => {
		api.getGift.mockResolvedValue(failure('GIFT_PLEDGE_NOT_FOUND'));
		await open(GiftPage);
		expect(has('gift-invalid')).toBe(true);
		expect(has('gift-load-failed')).toBe(false);
	});

	it('says a closed gift is no longer available', async () => {
		api.getGift.mockResolvedValue(failure('GIFT_PLEDGE_CLOSED'));
		await open(GiftPage);
		expect(has('gift-closed')).toBe(true);
		expect(text()).toContain('no longer available');
	});

	it('does not blame the link for a network or server failure, and can try again', async () => {
		api.getGift.mockResolvedValueOnce(failure('UNEXPECTED'));
		api.getGift.mockResolvedValueOnce({ ok: true, data: gift });
		await open(GiftPage);
		expect(has('gift-load-failed')).toBe(true);
		expect(has('gift-invalid')).toBe(false);
		document.querySelector<HTMLButtonElement>('[data-testid="gift-load-failed"] button')!.click();
		await settle();
		expect(has('gift-certificate')).toBe(true);
		expect(has('gift-load-failed')).toBe(false);
	});

	it('treats a server error the same way', async () => {
		api.getGift.mockResolvedValue(failure('GIFT_PLEDGES_UNAVAILABLE'));
		await open(GiftPage);
		expect(has('gift-load-failed')).toBe(true);
	});
});

describe("the giver's confirm page", () => {
	it('says a closed or expired gift is no longer available', async () => {
		api.confirmGift.mockResolvedValue(failure('GIFT_PLEDGE_CLOSED'));
		await open(ConfirmPage);
		document.querySelector<HTMLButtonElement>('[data-testid="gift-confirm"]')!.click();
		await settle();
		expect(api.toastError).toHaveBeenCalledTimes(1);
		expect(api.toastError.mock.calls[0]![0]).toContain('no longer available');
	});
});

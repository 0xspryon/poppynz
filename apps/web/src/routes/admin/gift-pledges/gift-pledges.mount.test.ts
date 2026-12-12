// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	listGiftPledges: vi.fn(),
	setGiftStatus: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn()
}));

vi.mock('$lib/api/gift-pledges', () => ({ ...api, GIFT_NEEDS: [] }));
vi.mock('$lib/toast.svelte', () => ({
	toast: { success: api.toastSuccess, error: api.toastError, info: vi.fn() }
}));

import GiftPledgesPage from './+page.svelte';

const settle = async () => {
	for (let i = 0; i < 6; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};

const gift = (overrides: Record<string, unknown> = {}) => ({
	id: 'gift-1',
	giverName: 'Priya',
	giverEmail: 'priya@example.com',
	recipientName: 'Dana',
	recipientEmail: 'dana@example.com',
	amountCents: 10_000,
	deliverOn: null,
	deliveredAt: null,
	deliveryFailedAt: null,
	postalCode: null,
	needs: null,
	needsNote: null,
	needsSharedAt: null,
	status: 'open',
	...overrides
});

let page: ReturnType<typeof mount> | undefined;
const open = async (gifts: Array<ReturnType<typeof gift>>) => {
	api.listGiftPledges.mockResolvedValue({ ok: true, data: { gifts } });
	page = mount(GiftPledgesPage, { target: document.body });
	await settle();
	return document.querySelector<HTMLSelectElement>('select')!;
};
const choose = async (select: HTMLSelectElement, value: string) => {
	select.value = value;
	select.dispatchEvent(new Event('change', { bubbles: true }));
	await settle();
};

afterEach(() => {
	if (page) void unmount(page);
	page = undefined;
	vi.clearAllMocks();
	document.body.innerHTML = '';
});

describe('admin gift pledges', () => {
	it('keeps the new status once it is saved', async () => {
		api.setGiftStatus.mockResolvedValue({ ok: true, data: { id: 'gift-1', status: 'closed' } });
		const select = await open([gift()]);
		await choose(select, 'closed');
		expect(api.setGiftStatus).toHaveBeenCalledWith('gift-1', 'closed');
		expect(select.value).toBe('closed');
		expect(api.toastSuccess).toHaveBeenCalledTimes(1);
	});

	it('puts the select back and toasts when the save fails', async () => {
		api.setGiftStatus.mockResolvedValue({ ok: false, error: { code: 'UNEXPECTED' } });
		const select = await open([gift()]);
		await choose(select, 'closed');
		expect(select.value).toBe('open');
		expect(api.toastError).toHaveBeenCalledTimes(1);
		expect(api.toastSuccess).not.toHaveBeenCalled();
	});

	it('shows a certificate that could not be delivered', async () => {
		await open([gift({ deliveryFailedAt: '2026-12-11T20:00:00.000Z' })]);
		expect(document.querySelector('[data-testid="gift-delivery-failed"]')).not.toBeNull();
	});
});

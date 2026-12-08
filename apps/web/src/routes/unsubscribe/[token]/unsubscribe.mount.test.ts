// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { unsubscribe, error } = vi.hoisted(() => ({ unsubscribe: vi.fn(), error: vi.fn() }));
vi.mock('$app/state', () => ({ page: { params: { token: 'token-1' } } }));
vi.mock('$lib/api/unsubscribe', () => ({ unsubscribeFromReminders: unsubscribe }));
vi.mock('$lib/toast.svelte', () => ({ toast: { error, items: [] } }));
vi.mock('$lib/components/ToastHost.svelte', () => ({ default: () => {} }));

import Page from './+page.svelte';

const button = () =>
	[...document.querySelectorAll('button')].find(
		(item) => item.textContent?.trim() === 'Unsubscribe'
	);

describe('unsubscribe page', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		vi.clearAllMocks();
	});

	it('unsubscribes on the click, not on opening the link', async () => {
		unsubscribe.mockResolvedValue({ ok: true, data: { unsubscribed: true } });
		const app = mount(Page, { target: document.body });
		flushSync();
		expect(unsubscribe).not.toHaveBeenCalled();
		button()!.click();
		await vi.waitFor(() => expect(document.body.textContent).toContain("You're unsubscribed"));
		expect(unsubscribe).toHaveBeenCalledWith('token-1');
		expect(button()).toBeUndefined();
		unmount(app);
	});

	it('says so when the link is not valid', async () => {
		unsubscribe.mockResolvedValue({ ok: false, error: { code: 'UNSUBSCRIBE_LINK_INVALID' } });
		const app = mount(Page, { target: document.body });
		flushSync();
		button()!.click();
		await vi.waitFor(() =>
			expect(error).toHaveBeenCalledWith(expect.stringContaining("isn't valid"))
		);
		unmount(app);
	});
});

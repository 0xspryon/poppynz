// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { requestSignInCode } = vi.hoisted(() => ({ requestSignInCode: vi.fn() }));
vi.mock('$lib/api/auth', () => ({ requestSignInCode }));
const { replaceState, pageUrl } = vi.hoisted(() => ({
	replaceState: vi.fn(),
	pageUrl: { current: new URL('http://localhost/auth/sign-in') }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/replace-url', () => ({ replaceUrlWhenReady: replaceState }));
vi.mock('$app/state', () => ({
	page: {
		get url() {
			return pageUrl.current;
		}
	}
}));

import { overwriteGetLocale } from '$lib/paraglide/runtime';
import { toast } from '$lib/toast.svelte';
import SignInPage from './+page.svelte';

const settle = async () => {
	for (let i = 0; i < 4; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};

afterEach(() => {
	document.body.innerHTML = '';
	overwriteGetLocale(() => 'en');
});

describe('sign-in page in French', () => {
	it('renders its copy in French', () => {
		overwriteGetLocale(() => 'fr');
		const app = mount(SignInPage, { target: document.body });
		flushSync();
		const text = document.body.textContent ?? '';
		expect(document.body.querySelector('h2')?.textContent?.trim()).not.toBe('');
		expect(text).toMatch(/courriel/i);
		expect(text).not.toMatch(/\bemail\b|Sign in|Send/);
		unmount(app);
	});

	it('shows a typed API error in French', async () => {
		overwriteGetLocale(() => 'fr');
		requestSignInCode.mockResolvedValue({
			ok: false,
			error: { code: 'USER_NOT_FOUND', message: 'User not found' }
		});
		const app = mount(SignInPage, { target: document.body });
		flushSync();
		const input = document.body.querySelector('input[type="email"]') as HTMLInputElement;
		input.value = 'kay@example.com';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
		await settle();
		const text = document.body.textContent ?? '';
		expect(text).not.toContain('User not found');
		expect(text).toMatch(/compte/i);
		unmount(app);
	});
});

describe('sign-in page after an old sign-in link', () => {
	it('says links were replaced by codes and cleans the URL', () => {
		overwriteGetLocale(() => 'en');
		pageUrl.current = new URL('http://localhost/auth/sign-in?link=retired');
		const info = vi.spyOn(toast, 'info');
		const app = mount(SignInPage, { target: document.body });
		flushSync();
		expect(info).toHaveBeenCalledWith(expect.stringMatching(/6-digit code/), {
			title: 'Sign-in links have been replaced'
		});
		expect(replaceState).toHaveBeenCalledWith('/auth/sign-in');
		unmount(app);
		pageUrl.current = new URL('http://localhost/auth/sign-in');
	});
});

// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	getPendingAuth: vi.fn(),
	verifyCode: vi.fn(),
	resendSignInCode: vi.fn(),
	getDevSignInCode: vi.fn()
}));
vi.mock('$lib/api/auth', () => api);
const nav = vi.hoisted(() => ({ goto: vi.fn(), replaceState: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: nav.goto }));
vi.mock('$lib/replace-url', () => ({ replaceUrlWhenReady: nav.replaceState }));
vi.mock('$lib/role-landing', () => ({
	resolveLanding: async (role: string | null) => (role === 'family' ? '/family/profile' : null)
}));

import { overwriteGetLocale } from '$lib/paraglide/runtime';
import { toast } from '$lib/toast.svelte';
import CheckEmailPage from './+page.svelte';

const settle = async () => {
	for (let i = 0; i < 4; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};

const codeInput = () =>
	document.body.querySelector('input[autocomplete="one-time-code"]') as HTMLInputElement;
const submitButton = () =>
	document.body.querySelector('button[type="submit"]') as HTMLButtonElement;
const type = (input: HTMLInputElement, value: string) => {
	input.value = value;
	input.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};

beforeEach(() => {
	overwriteGetLocale(() => 'en');
	api.getPendingAuth.mockReturnValue({
		email: 'kay@example.com',
		role: null,
		intent: 'sign-in',
		sentAt: Date.now()
	});
});

afterEach(() => {
	document.body.innerHTML = '';
	window.history.replaceState(null, '', '/');
	vi.clearAllMocks();
	vi.restoreAllMocks();
});

describe('check-email page', () => {
	it('fills in the code from the mail link but waits for a click', async () => {
		api.getPendingAuth.mockReturnValue(null);
		window.history.replaceState(null, '', '/auth/check-email#email=kay%40example.com&code=123456');

		const app = mount(CheckEmailPage, { target: document.body });
		await settle();

		expect(codeInput().value).toBe('123456');
		expect((document.body.querySelector('input[type="email"]') as HTMLInputElement).value).toBe(
			'kay@example.com'
		);
		expect(document.body.textContent).toContain('We filled in the code from your email');
		expect(nav.replaceState).toHaveBeenCalledWith('/auth/check-email');
		expect(api.verifyCode).not.toHaveBeenCalled();
		unmount(app);
	});

	it('keeps the sign-in button off until six digits are entered, dropping other characters', () => {
		const app = mount(CheckEmailPage, { target: document.body });
		flushSync();

		type(codeInput(), '12 3-4');
		expect(codeInput().value).toBe('1234');
		expect(submitButton().disabled).toBe(true);
		type(codeInput(), '123 456');
		expect(codeInput().value).toBe('123456');
		expect(submitButton().disabled).toBe(false);
		unmount(app);
	});

	it('signs in with the code and lands on the role home', async () => {
		api.verifyCode.mockResolvedValue({ ok: true, data: { role: 'family' } });
		const app = mount(CheckEmailPage, { target: document.body });
		flushSync();

		type(codeInput(), '123456');
		document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
		await settle();

		expect(api.verifyCode).toHaveBeenCalledWith({ email: 'kay@example.com', code: '123456' });
		expect(nav.goto).toHaveBeenCalledWith('/family/profile', { replaceState: true });
		unmount(app);
	});

	it('shows a toast for a wrong code and keeps it for correction', async () => {
		api.verifyCode.mockResolvedValue({
			ok: false,
			error: { code: 'INVALID_CODE', message: 'That code is not right.' }
		});
		const error = vi.spyOn(toast, 'error');
		const app = mount(CheckEmailPage, { target: document.body });
		flushSync();

		type(codeInput(), '000000');
		document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
		await settle();

		expect(error).toHaveBeenCalledWith("That code isn't right. Check the email and try again.", {
			title: "Couldn't sign you in"
		});
		expect(nav.goto).not.toHaveBeenCalled();
		expect(codeInput().value).toBe('000000');
		unmount(app);
	});

	it('clears a spent code so a new one can be requested', async () => {
		api.verifyCode.mockResolvedValue({
			ok: false,
			error: { code: 'TOO_MANY_ATTEMPTS', message: 'Too many wrong codes.' }
		});
		const app = mount(CheckEmailPage, { target: document.body });
		flushSync();

		type(codeInput(), '000000');
		document.body.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
		await settle();

		expect(codeInput().value).toBe('');
		unmount(app);
	});
});

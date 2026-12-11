// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ active: true }));
vi.mock('$app/environment', () => ({ browser: true }));
vi.mock('$lib/api/profile', () => ({ getSession: () => ({ email: 'ana@example.test' }) }));
vi.mock('$lib/onboarding.svelte', () => ({
	onboarding: {
		get active() {
			return state.active;
		}
	}
}));

import WelcomeIntro from './WelcomeIntro.svelte';

const stored = new Map<string, string>();
vi.stubGlobal('localStorage', {
	getItem: (key: string) => stored.get(key) ?? null,
	setItem: (key: string, value: string) => void stored.set(key, value),
	clear: () => stored.clear()
});

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const render = (role: 'family' | 'service-provider') => {
	const app = mount(WelcomeIntro, { target: document.body, props: { role } });
	flushSync();
	return app;
};

describe('WelcomeIntro', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		localStorage.clear();
		state.active = true;
	});

	it('tells a new family what Poppynz is and what happens next', () => {
		const app = render('family');
		expect(text()).toContain('Welcome to Poppynz');
		expect(text()).toContain('connects families with caring, background-checked helpers');
		expect(text()).toContain('5 business days');
		unmount(app);
	});

	it('speaks to helpers about families finding them', () => {
		const app = render('service-provider');
		expect(text()).toContain('families find you');
		unmount(app);
	});

	it('goes away when dismissed, and stays away for that account', () => {
		const first = render('family');
		document.querySelector<HTMLButtonElement>('[data-testid="welcome-intro"] button')!.click();
		flushSync();
		expect(document.querySelector('[data-testid="welcome-intro"]')).toBeNull();
		unmount(first);
		const again = render('family');
		expect(document.querySelector('[data-testid="welcome-intro"]')).toBeNull();
		unmount(again);
	});

	it('is not shown once getting started is finished', () => {
		state.active = false;
		const app = render('family');
		expect(document.querySelector('[data-testid="welcome-intro"]')).toBeNull();
		unmount(app);
	});
});

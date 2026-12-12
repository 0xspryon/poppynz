// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
	path: '/family/needs',
	active: true,
	owner: 'ana@x.test' as string | null,
	steps: [] as Array<{ key: string; status: string; title: string; href: string }>
}));
const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock('$app/state', () => ({
	page: {
		get url() {
			return new URL(`http://localhost${state.path}`);
		}
	}
}));
vi.mock('$lib/toast.svelte', () => ({ toast: { success: toastSuccess, error: vi.fn() } }));
vi.mock('$lib/onboarding.svelte', () => ({
	onboarding: {
		get active() {
			return state.active;
		},
		get owner() {
			return state.owner;
		},
		get current() {
			return { journey: {} };
		},
		get journey() {
			const done = state.steps.filter((step) => step.status === 'done').length;
			return { completed: done, total: state.steps.length, complete: false };
		}
	}
}));
vi.mock('$lib/onboarding-steps', () => ({ stepViews: () => state.steps }));

import OnboardingGuide from './OnboardingGuide.svelte';

const familySteps = (needs = 'todo') => [
	{ key: 'profile', status: 'done', title: 'Your area', href: '/family/profile' },
	{ key: 'needs', status: needs, title: 'What you need', href: '/family/needs' },
	{
		key: 'safety_verification',
		status: 'todo',
		title: 'Safety check',
		href: '/family/verification'
	},
	{ key: 'submit', status: 'locked', title: 'Submit', href: '/family/approval' },
	{ key: 'approval', status: 'locked', title: 'Approval', href: '/family/approval' }
];
const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const render = () => {
	const app = mount(OnboardingGuide, { target: document.body, props: { role: 'family' } });
	flushSync();
	return app;
};

describe('OnboardingGuide', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		state.path = '/family/needs';
		state.active = true;
		state.owner = 'ana@x.test';
		toastSuccess.mockReset();
	});

	it('shows the step, progress, why we ask, who sees it, and Back / Next', () => {
		state.steps = familySteps();
		const app = render();
		expect(text()).toContain('Step 2 of 5');
		expect(text()).toContain('1 of 5 done');
		expect(text()).toContain('What you need');
		expect(text()).toContain('Why we ask:');
		expect(text()).toContain('never your exact address');
		expect(document.querySelector('[data-testid="guide-back"]')?.getAttribute('href')).toBe(
			'/family/profile'
		);
		const next = document.querySelector('[data-testid="guide-next"]')!;
		expect(next.getAttribute('href')).toBe('/family/verification');
		expect(next.textContent).toContain('Next: Safety check');
		expect(text()).toContain('You can come back anytime');
		unmount(app);
	});

	it('stays out of pages that are not a step, and once onboarding is done', () => {
		state.steps = familySteps();
		state.path = '/family/messages';
		const off = render();
		expect(document.querySelector('[data-testid="onboarding-guide"]')).toBeNull();
		unmount(off);
		state.path = '/family/needs';
		state.active = false;
		const done = render();
		expect(document.querySelector('[data-testid="onboarding-guide"]')).toBeNull();
		unmount(done);
	});

	it('cheers once when a step turns done', () => {
		state.steps = familySteps('todo');
		const first = render();
		unmount(first);
		state.steps = familySteps('done');
		const second = render();
		expect(toastSuccess).toHaveBeenCalledTimes(1);
		expect(toastSuccess.mock.calls[0]?.[1]).toMatchObject({ title: 'Nice! What you need: done' });
		unmount(second);
	});

	it('does not cheer someone else signing in on the same browser', () => {
		state.steps = familySteps('todo');
		const first = render();
		unmount(first);
		// Another account, whose step was already done.
		state.owner = 'ben@x.test';
		state.steps = familySteps('done');
		const second = render();
		expect(toastSuccess).not.toHaveBeenCalled();
		unmount(second);
	});
});

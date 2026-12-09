// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { getOnboardingState, getFamilyOnboardingState, submitApprovalRequest } = vi.hoisted(() => ({
	getOnboardingState: vi.fn(),
	getFamilyOnboardingState: vi.fn(),
	submitApprovalRequest: vi.fn()
}));

vi.mock('$lib/api/onboarding', () => ({
	getOnboardingState,
	getFamilyOnboardingState,
	submitApprovalRequest
}));
vi.mock('$app/navigation', () => ({ afterNavigate: () => {}, goto: vi.fn() }));

import { onboarding } from '$lib/onboarding.svelte';
import DashboardPage from './+page.svelte';

/** A fresh object per call, like a real response — the historical infinite
 * request loop only reproduces when each fetch yields a new reference. */
const freshOnboardingState = () => ({
	userId: 'user-1',
	firstName: 'Pat',
	lastName: 'Helper',
	progress: { completed: 1, total: 3 },
	steps: {
		profile: { complete: false, missingFields: ['phoneNumber'] },
		documents: { complete: false, requiredSubmitted: 1, requiredTotal: 3 },
		services: { complete: false, count: 0 }
	},
	journey: {
		steps: [
			{ key: 'profile', status: 'todo' },
			{ key: 'services', status: 'todo' },
			{ key: 'documents', status: 'todo' },
			{ key: 'vetting', status: 'todo' },
			{ key: 'submit', status: 'locked' },
			{ key: 'approval', status: 'locked' },
			{ key: 'payouts', status: 'done' }
		],
		nextStep: 'profile',
		completed: 1,
		total: 7,
		complete: false
	},
	documents: [],
	approval: null,
	latestApprovalRequest: null,
	canSubmit: true,
	warnings: { missingRequiredDocuments: [], missingServicesOffered: true }
});

/** Several macrotask turns, so any fetch loop would show in the call count. */
const settle = async () => {
	for (let i = 0; i < 6; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};

/** What the role layout does before the page renders. */
const startAsHelper = async (state = freshOnboardingState()) => {
	getOnboardingState.mockResolvedValue({ ok: true, data: state });
	await onboarding.start('service-provider', 'pat@example.test');
};

describe('service-provider dashboard', () => {
	beforeEach(() => {
		localStorage.clear();
		onboarding.role = null;
		onboarding.hidden = false;
	});

	afterEach(() => {
		vi.clearAllMocks();
		document.body.innerHTML = '';
	});

	it('reads the shared journey without fetching it again', async () => {
		await startAsHelper();
		const app = mount(DashboardPage, { target: document.body });
		await settle();

		// Unmount before asserting so a regression can't leave a loop running.
		const calls = getOnboardingState.mock.calls.length;
		unmount(app);
		expect(calls).toBe(1);
	});

	it('shows the getting-started card with the next step and what the profile is missing (UAT #21)', async () => {
		const state = freshOnboardingState();
		state.steps.profile.missingFields = ['photo'];
		await startAsHelper(state);
		const app = mount(DashboardPage, { target: document.body });
		await settle();
		const next = document.querySelector('[data-testid="getting-started-next"]')?.textContent ?? '';
		const text = document.body.textContent ?? '';
		unmount(app);
		expect(next).toContain('Next step: Tell families about yourself');
		expect(text).toContain('Still missing: profile photo');
		expect(text).toContain('1 of 7 complete');
	});

	it('hides the card when closed and remembers it', async () => {
		await startAsHelper();
		const app = mount(DashboardPage, { target: document.body });
		await settle();
		document.querySelector<HTMLButtonElement>('button[aria-label="Hide getting started"]')!.click();
		flushSync();
		const shown = document.getElementById('getting-started') !== null;
		unmount(app);
		expect(shown).toBe(false);
		expect(localStorage.getItem('poppynz.getting-started-hidden.pat@example.test')).toBe('1');
	});

	it('lists what is missing in a dialog when submitting is refused', async () => {
		await startAsHelper();
		submitApprovalRequest.mockResolvedValue({
			ok: false,
			error: {
				code: 'APPROVAL_REQUEST_INCOMPLETE',
				message: 'Before you submit: …',
				blockers: [
					{ kind: 'photo_missing' },
					{ kind: 'document_missing', documentTypeId: 'type-1', name: 'Government ID' }
				]
			}
		});
		const app = mount(DashboardPage, { target: document.body });
		await settle();
		const submit = [...document.querySelectorAll('button')].find(
			(button) => button.textContent?.trim() === 'Submit for review'
		)!;
		submit.click();
		await settle();
		const dialog = document.querySelector('[data-testid="submit-blockers-dialog"]');
		const links = [...(dialog?.querySelectorAll('a') ?? [])].map((link) => [
			link.textContent?.trim(),
			link.getAttribute('href')
		]);
		const text = dialog?.textContent ?? '';
		const toasts = document.querySelectorAll('[role="alert"]').length;
		unmount(app);
		expect(text).toContain('Not ready to submit yet');
		expect(text).toContain('Government ID hasn’t been uploaded yet');
		expect(links).toEqual([
			['Add photo', '/service-provider/profile'],
			['Upload', '/service-provider/verification']
		]);
		expect(toasts).toBe(0);
	});

	it('drops the card once onboarding is complete', async () => {
		const state = freshOnboardingState();
		state.journey = {
			...state.journey,
			steps: state.journey.steps.map((step) => ({ ...step, status: 'done' })),
			nextStep: null as never,
			completed: 7,
			complete: true
		};
		await startAsHelper(state);
		const app = mount(DashboardPage, { target: document.body });
		await settle();
		const shown = document.getElementById('getting-started') !== null;
		unmount(app);
		expect(shown).toBe(false);
	});
});

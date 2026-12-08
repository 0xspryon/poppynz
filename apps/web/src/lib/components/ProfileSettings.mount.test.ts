// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	getProfile: vi.fn(),
	updateProfile: vi.fn(),
	updateProfileLocation: vi.fn(),
	uploadProfilePhoto: vi.fn(),
	getPlaceSuggestions: vi.fn(),
	getFamilyOnboardingState: vi.fn(),
	getOnboardingState: vi.fn(),
	goto: vi.fn(),
	toastSuccess: vi.fn(),
	toastInfo: vi.fn()
}));

vi.mock('$lib/api/provider-profile', () => ({
	getProfile: api.getProfile,
	updateProfile: api.updateProfile,
	updateProfileLocation: api.updateProfileLocation,
	uploadProfilePhoto: api.uploadProfilePhoto,
	getPlaceSuggestions: api.getPlaceSuggestions
}));
vi.mock('$lib/api/onboarding', () => ({
	getFamilyOnboardingState: api.getFamilyOnboardingState,
	getOnboardingState: api.getOnboardingState
}));
vi.mock('$app/navigation', () => ({ goto: api.goto }));
vi.mock('$lib/toast.svelte', () => ({
	toast: { success: api.toastSuccess, info: api.toastInfo, error: vi.fn() }
}));

import { onboarding } from '$lib/onboarding.svelte';
import ProfileSettings from './ProfileSettings.svelte';

const profile = {
	userId: 'user-1',
	firstName: 'Fiona',
	lastName: 'Family',
	gender: null,
	phoneNumber: null,
	dateOfBirth: null,
	shortBio: null,
	image: null,
	address: null,
	city: null,
	stateProvince: null,
	country: null
};

const familyJourney = (profileStatus: 'done' | 'todo') => ({
	ok: true,
	data: {
		journey: {
			steps: [
				{ key: 'profile', status: profileStatus },
				{ key: 'needs', status: 'todo' },
				{ key: 'safety_verification', status: 'todo' },
				{ key: 'submit', status: 'locked' },
				{ key: 'approval', status: 'locked' }
			],
			nextStep: profileStatus === 'done' ? 'needs' : 'profile',
			completed: profileStatus === 'done' ? 1 : 0,
			total: 5,
			complete: false
		},
		latestApprovalRequest: null
	}
});

const settle = async () => {
	for (let i = 0; i < 4; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};

const render = () =>
	mount(ProfileSettings, {
		target: document.body,
		props: { description: '', bioPlaceholder: '', audience: 'family' }
	});

const submit = () =>
	document
		.querySelector('form')!
		.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

describe('ProfileSettings — Save & continue', () => {
	beforeEach(() => {
		// jsdom has no layout, so no scrolling.
		Element.prototype.scrollIntoView = vi.fn();
		onboarding.role = null;
		api.getProfile.mockResolvedValue({ ok: true, data: profile });
		api.updateProfile.mockResolvedValue({ ok: true, data: profile });
	});

	afterEach(() => {
		vi.clearAllMocks();
		document.body.innerHTML = '';
	});

	it('moves on to the next step after saving', async () => {
		api.getFamilyOnboardingState.mockResolvedValue(familyJourney('done'));
		await onboarding.start('family', 'fiona@example.test');
		const app = render();
		await settle();
		const label = document.querySelector('button[type="submit"]')?.textContent?.trim();
		submit();
		await settle();
		unmount(app);
		expect(label).toBe('Save & continue');
		expect(api.goto).toHaveBeenCalledWith('/family/needs');
	});

	it('stays and asks for the home location when that is what is missing', async () => {
		api.getFamilyOnboardingState.mockResolvedValue(familyJourney('todo'));
		await onboarding.start('family', 'fiona@example.test');
		const app = render();
		await settle();
		submit();
		await settle();
		unmount(app);
		expect(api.goto).not.toHaveBeenCalled();
		expect(api.toastInfo).toHaveBeenCalledWith('Add your home location below to continue.');
	});

	it('is a plain save once onboarding is complete', async () => {
		const done = familyJourney('done');
		done.data.journey = {
			...done.data.journey,
			steps: done.data.journey.steps.map((step) => ({ ...step, status: 'done' })),
			nextStep: null as never,
			completed: 5,
			complete: true
		};
		api.getFamilyOnboardingState.mockResolvedValue(done);
		await onboarding.start('family', 'fiona@example.test');
		const app = render();
		await settle();
		const label = document.querySelector('button[type="submit"]')?.textContent?.trim();
		submit();
		await settle();
		unmount(app);
		expect(label).toBe('Save profile');
		expect(api.goto).not.toHaveBeenCalled();
	});
});

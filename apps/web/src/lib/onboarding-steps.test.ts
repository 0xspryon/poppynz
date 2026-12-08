import { describe, expect, it } from 'vitest';
import type { Journey } from '$lib/onboarding.svelte';
import { gettingStartedHref, stepHref, withGettingStarted } from './onboarding-steps';

const journey = (overrides: Partial<Journey> = {}): Journey =>
	({
		steps: [
			{ key: 'profile', status: 'done' },
			{ key: 'needs', status: 'done' },
			{ key: 'safety_verification', status: 'todo' },
			{ key: 'submit', status: 'locked' },
			{ key: 'approval', status: 'locked' }
		],
		nextStep: 'safety_verification',
		completed: 2,
		total: 5,
		complete: false,
		...overrides
	}) as Journey;

const items = [
	{ href: '/family/find', label: 'Find help', icon: 'la-search' },
	{ href: '/family/verification', label: 'Safety verification', icon: 'la-shield-alt' },
	{ href: '/family/approval', label: 'Approval', icon: 'la-user-shield' }
] as Parameters<typeof withGettingStarted>[1];

describe('withGettingStarted', () => {
	it('adds a Getting started entry with progress and marks the next step', () => {
		const result = withGettingStarted('family', items, journey());
		expect(result[0]).toMatchObject({
			href: '/family/find?getting-started',
			label: 'Getting started',
			badge: '2/5'
		});
		expect(result.find((item) => item.href === '/family/verification')?.badge).toBe('To do');
		expect(result.find((item) => item.href === '/family/approval')?.badge).toBeUndefined();
	});

	it('leaves the items alone once onboarding is complete', () => {
		expect(withGettingStarted('family', items, journey({ complete: true, nextStep: null }))).toBe(
			items
		);
	});

	it('leaves the items alone until the journey has loaded', () => {
		expect(withGettingStarted('family', items, null)).toBe(items);
	});

	it('keeps a more specific badge on the next step', () => {
		const withCount = [{ ...items[1], badge: 2 }];
		const result = withGettingStarted('family', withCount, journey());
		expect(result[1]?.badge).toBe(2);
	});

	it('marks nothing while the applicant only waits on review', () => {
		const result = withGettingStarted('family', items, journey({ nextStep: null }));
		expect(result.slice(1).every((item) => item.badge === undefined)).toBe(true);
	});
});

describe('stepHref', () => {
	it('sends a helper to the review section for submitting and approval', () => {
		expect(stepHref('service-provider', 'submit')).toBe('/service-provider/verification#review');
		expect(stepHref('service-provider', 'approval')).toBe('/service-provider/verification#review');
		expect(stepHref('service-provider', 'vetting')).toBe('/service-provider/verification#vouches');
	});

	it('opens the card on each role landing', () => {
		expect(gettingStartedHref('service-provider')).toBe(
			'/service-provider/dashboard?getting-started'
		);
	});
});

// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FamilyOnboardingState } from '$lib/api/onboarding';
import GettingStartedCard from './GettingStartedCard.svelte';

type Status = 'done' | 'in_review' | 'todo' | 'locked';

const familyState = (
	statuses: [Status, Status, Status, Status, Status],
	overrides: Partial<FamilyOnboardingState> = {}
) => {
	const keys = ['profile', 'needs', 'safety_verification', 'submit', 'approval'] as const;
	const steps = keys.map((key, index) => ({ key, status: statuses[index] }));
	return {
		userId: 'user-1',
		firstName: 'Fiona',
		progress: { completed: 0, total: 0 },
		steps: {
			location: { complete: true },
			needs: { complete: true, count: 2 },
			documents: { complete: false, requiredSubmitted: 0, requiredTotal: 1 }
		},
		journey: {
			steps,
			nextStep: steps.find((step) => step.status === 'todo')?.key ?? null,
			completed: steps.filter((step) => step.status === 'done').length,
			total: steps.length,
			complete: steps.every((step) => step.status === 'done')
		},
		documents: [],
		screening: { country: 'CA', livedAbroadCountries: null, abroadCountryOptions: [] },
		safetyVerification: { status: 'not_started', verified: false, expiresOn: null },
		approval: null,
		latestApprovalRequest: null,
		canSubmit: true,
		warnings: { missingRequiredDocuments: [], missingServicesOffered: false },
		...overrides
	} as unknown as FamilyOnboardingState;
};

const render = (state: FamilyOnboardingState, onhide = vi.fn()) => {
	const app = mount(GettingStartedCard, {
		target: document.body,
		props: { role: 'family', state, onhide }
	});
	flushSync();
	return app;
};

describe('GettingStartedCard (family)', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('leads with the next step, its link, and the email reminder', () => {
		const app = render(familyState(['done', 'done', 'todo', 'locked', 'locked']));
		const next = document.querySelector('[data-testid="getting-started-next"]');
		const link = next?.querySelector('a');
		const text = document.body.textContent ?? '';
		unmount(app);
		expect(next?.textContent).toContain('Next step: Complete your safety check');
		expect(next?.textContent).toContain("We've also emailed you these steps.");
		expect(link?.getAttribute('href')).toBe('/family/verification');
		expect(text).toContain('2 of 5 complete');
		expect(text).toContain('Unlocks once the steps above are done.');
		expect(text).toContain('reopen it anytime from Getting started in the menu');
	});

	it('explains the wait, with the 5-business-day due date, once submitted', () => {
		const app = render(
			familyState(['done', 'done', 'in_review', 'done', 'in_review'], {
				latestApprovalRequest: {
					id: 'request-1',
					status: 'submitted',
					reason: null,
					// A Thursday: five business days later is the next Thursday.
					submittedAt: '2026-12-03T10:00:00',
					reviewedAt: null
				}
			})
		);
		const waiting = document.querySelector('[data-testid="getting-started-waiting"]');
		const hasNext = document.querySelector('[data-testid="getting-started-next"]') !== null;
		unmount(app);
		expect(hasNext).toBe(false);
		expect(waiting?.textContent).toContain('up to 5 business days');
		expect(waiting?.textContent).toMatch(/Dec\.? 10, 2026|10 Dec\.? 2026/);
	});

	it('calls onhide from the close button', () => {
		const onhide = vi.fn();
		const app = render(familyState(['todo', 'todo', 'todo', 'locked', 'locked']), onhide);
		document.querySelector<HTMLButtonElement>('button[aria-label="Hide getting started"]')!.click();
		unmount(app);
		expect(onhide).toHaveBeenCalledOnce();
	});
});

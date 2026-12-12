// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const {
	listAdminOnboarding,
	listOnboardingOutreach,
	sendOnboardingReminder,
	logOnboardingContact,
	toastSuccess,
	toastError
} = vi.hoisted(() => ({
	listAdminOnboarding: vi.fn(),
	listOnboardingOutreach: vi.fn(),
	sendOnboardingReminder: vi.fn(),
	logOnboardingContact: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn()
}));

vi.mock('$lib/api/admin-onboarding', () => ({
	listAdminOnboarding,
	listOnboardingOutreach,
	sendOnboardingReminder,
	logOnboardingContact
}));
vi.mock('$lib/toast.svelte', () => ({
	toast: { success: toastSuccess, error: toastError, info: vi.fn() }
}));

import OnboardingPage from './+page.svelte';

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const settle = async () => {
	for (let i = 0; i < 6; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};
const buttons = (testId: string) =>
	[...document.querySelectorAll<HTMLButtonElement>(`[data-testid="${testId}"]`)];
const dialogButton = (label: string) =>
	[...document.querySelectorAll<HTMLButtonElement>('dialog button')].find(
		(button) => button.textContent?.trim() === label
	);

const times = (signupToApproved: number | null) => ({
	reached: { signedUp: 2, submitted: 1, approved: 1, firstCare: 0 },
	legs: [
		{ key: 'signedUpToSubmitted', medianDays: 2, count: 1 },
		{ key: 'submittedToApproved', medianDays: 1.5, count: 1 },
		{ key: 'signedUpToApproved', medianDays: signupToApproved, count: 1 },
		{ key: 'approvedToFirstCare', medianDays: null, count: 0 }
	]
});

const applicant = (overrides: Record<string, unknown>) => ({
	userId: 'u1',
	name: 'Ana B',
	email: 'ana@x.test',
	phoneNumber: '+1 555 0100',
	role: 'family',
	banned: false,
	stage: {
		steps: [
			{ key: 'profile', status: 'done' },
			{ key: 'needs', status: 'todo' }
		],
		nextStep: 'needs',
		completed: 1,
		total: 2,
		complete: false
	},
	dates: {
		signedUp: '2026-12-01T12:00:00.000Z',
		lastActive: null,
		submitted: null,
		approved: null,
		firstCare: null
	},
	reminders: { sent: 1, last: null, unsubscribed: false, bounced: false },
	outreach: { count: 0, last: null },
	...overrides
});

const data = {
	applicants: [
		applicant({}),
		applicant({
			userId: 'u2',
			name: 'Hal Helper',
			email: 'hal@x.test',
			role: 'service-provider',
			stage: { steps: [], nextStep: null, completed: 4, total: 7, complete: false },
			reminders: { sent: 3, last: null, unsubscribed: true, bounced: false }
		})
	],
	leadTimes: {
		family: { allTime: times(3.5), last30Days: times(2) },
		serviceProvider: { allTime: times(9), last30Days: times(null) }
	}
};

afterEach(() => {
	vi.clearAllMocks();
	document.body.innerHTML = '';
});

describe('admin onboarding page', () => {
	it('shows lead times, everyone’s stage and dates, and filters by role', async () => {
		listAdminOnboarding.mockResolvedValue({ ok: true, data });
		const app = mount(OnboardingPage, { target: document.body });
		await settle();
		const shown = text();
		const [anaRemind, halRemind] = buttons('send-reminder');
		[...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')]
			.find((tab) => tab.textContent?.trim() === 'Helpers' && !tab.closest('[data-testid="lead-times"]'))
			?.click();
		flushSync();
		const helpersOnly = text();
		unmount(app);

		expect(shown).toContain('Sign-up → approved');
		expect(shown).toContain('3.5 days');
		expect(shown).toContain('Signed up 2 → Submitted 1 → Approved 1 → First care 0');
		expect(shown).toContain('Ana B');
		expect(shown).toContain('Next: Needs');
		expect(shown).toContain('1 of 2 done');
		expect(shown).toContain('Waiting on us');
		expect(shown).toContain('Unsubscribed');
		// Someone with a step to do can be reminded; someone who unsubscribed can't.
		expect(anaRemind?.disabled).toBe(false);
		expect(halRemind?.disabled).toBe(true);
		expect(helpersOnly).toContain('Hal Helper');
		expect(helpersOnly).not.toContain('Ana B');
	});

	it('sends a reminder after confirming, then reloads', async () => {
		listAdminOnboarding.mockResolvedValue({ ok: true, data });
		sendOnboardingReminder.mockResolvedValue({ ok: true, data: { outreach: {} } });
		const app = mount(OnboardingPage, { target: document.body });
		await settle();
		buttons('send-reminder')[0]?.click();
		flushSync();
		const confirm = text();
		dialogButton('Send reminder')?.click();
		await settle();
		unmount(app);

		expect(confirm).toContain('Email Ana B now?');
		expect(sendOnboardingReminder).toHaveBeenCalledWith('u1');
		expect(toastSuccess).toHaveBeenCalledWith('Reminder sent to Ana B.');
		expect(listAdminOnboarding).toHaveBeenCalledTimes(2);
	});

	it('logs a phone call with a note', async () => {
		listAdminOnboarding.mockResolvedValue({ ok: true, data });
		logOnboardingContact.mockResolvedValue({ ok: true, data: { outreach: {} } });
		const app = mount(OnboardingPage, { target: document.body });
		await settle();
		buttons('log-contact')[0]?.click();
		flushSync();
		const note = document.querySelector<HTMLTextAreaElement>('dialog textarea')!;
		note.value = ' Will finish tonight ';
		note.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		document.querySelector<HTMLFormElement>('dialog form')?.requestSubmit();
		await settle();
		unmount(app);

		expect(logOnboardingContact).toHaveBeenCalledWith('u1', {
			method: 'phone',
			note: 'Will finish tonight'
		});
		expect(toastSuccess).toHaveBeenCalledWith('Contact saved.');
	});

	it('shows an error toast when a send is refused', async () => {
		listAdminOnboarding.mockResolvedValue({ ok: true, data });
		sendOnboardingReminder.mockResolvedValue({
			ok: false,
			error: { code: 'ONBOARDING_NOTHING_TO_REMIND', message: 'x' }
		});
		const app = mount(OnboardingPage, { target: document.body });
		await settle();
		buttons('send-reminder')[0]?.click();
		flushSync();
		dialogButton('Send reminder')?.click();
		await settle();
		unmount(app);
		expect(toastError).toHaveBeenCalledWith('They have nothing to do right now.');
	});

	it('shows a retry state when the list cannot be loaded, and loads on retry', async () => {
		listAdminOnboarding.mockResolvedValueOnce({
			ok: false,
			error: { code: 'ONBOARDING_UNAVAILABLE', message: 'x' }
		});
		listAdminOnboarding.mockResolvedValue({ ok: true, data });
		const app = mount(OnboardingPage, { target: document.body });
		await settle();
		const failed = document.querySelector('[data-testid="onboarding-load-failed"]');
		expect(failed?.textContent).toContain('could not be loaded');
		failed?.querySelector('button')?.click();
		await settle();
		const shown = text();
		unmount(app);
		expect(shown).toContain('Ana B');
		expect(document.querySelector('[data-testid="onboarding-load-failed"]')).toBeNull();
	});

	it('marks an approved helper who owes a newly required document, and a revoked approval', async () => {
		listAdminOnboarding.mockResolvedValue({
			ok: true,
			data: {
				...data,
				applicants: [
					applicant({
						role: 'service-provider',
						stage: {
							steps: [
								{ key: 'documents', status: 'todo' },
								{ key: 'submit', status: 'done' },
								{ key: 'approval', status: 'done' }
							],
							nextStep: 'documents',
							completed: 2,
							total: 3,
							complete: false
						}
					}),
					applicant({
						userId: 'u2',
						name: 'Rae Revoked',
						dates: {
							signedUp: '2026-12-01T12:00:00.000Z',
							lastActive: null,
							submitted: '2026-12-02T12:00:00.000Z',
							approved: '2026-12-03T12:00:00.000Z',
							revoked: '2026-12-09T12:00:00.000Z',
							firstCare: null
						}
					})
				]
			}
		});
		const app = mount(OnboardingPage, { target: document.body });
		await settle();
		const shown = text();
		const [owesRemind] = buttons('send-reminder');
		const revoked = document.querySelector('[data-testid="approval-revoked"]')?.textContent;
		unmount(app);
		expect(shown).toContain('Approved, owes: Documents');
		// The reminder is the new-applicant mail.
		expect(owesRemind?.disabled).toBe(true);
		expect(revoked).toContain('revoked');
	});
});

// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
	applicant: vi.fn(),
	remind: vi.fn(),
	contact: vi.fn(),
	points: vi.fn(),
	adjust: vi.fn(),
	resolve: vi.fn()
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('$app/paths', () => ({ resolve: (path: string) => path }));
vi.mock('$lib/toast.svelte', () => ({ toast }));
vi.mock('$lib/api/admin-onboarding', () => ({
	getOnboardingApplicant: api.applicant,
	sendOnboardingReminder: api.remind,
	logOnboardingContact: api.contact
}));
vi.mock('$lib/api/points', () => ({
	getMemberPoints: api.points,
	adjustPoints: api.adjust,
	resolvePointsRedemption: api.resolve
}));

import UserDetails from './UserDetails.svelte';

const applicant = {
	applicant: {
		userId: 'u1',
		name: 'Ana Roy',
		email: 'ana@x.test',
		phoneNumber: null,
		role: 'family',
		banned: false,
		stage: { steps: [], nextStep: 'needs', completed: 1, total: 5, complete: false },
		dates: {
			signedUp: '2026-12-01T12:00:00.000Z',
			lastActive: null,
			submitted: null,
			approved: null,
			firstCare: null
		},
		reminders: { sent: 2, last: null, unsubscribed: false, bounced: false },
		outreach: { count: 1, last: '2026-12-10T12:00:00.000Z' }
	},
	outreach: [
		{
			id: 'o1',
			kind: 'logged',
			method: 'phone',
			note: 'Left a voicemail',
			adminName: 'Kay',
			createdAt: '2026-12-10T12:00:00.000Z'
		}
	]
};
const points = {
	balance: 1240,
	entries: [
		{ id: 'e1', points: 20, kind: 'paid_hours', note: null, createdAt: '2026-12-05T12:00:00.000Z' }
	],
	redemptions: [
		{
			id: 'r1',
			rewardKey: 'care-hour',
			points: 500,
			status: 'requested',
			note: null,
			createdAt: '2026-12-06T12:00:00.000Z',
			handledAt: null
		}
	]
};

const section = (testId: string) =>
	document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
const text = (testId: string) => section(testId)?.textContent?.replace(/\s+/g, ' ') ?? '';
const settle = async () => {
	for (let i = 0; i < 6; i += 1) await Promise.resolve();
	flushSync();
};
const button = (label: string, within: ParentNode = document) =>
	[...within.querySelectorAll('button')].find((el) => el.textContent?.trim() === label)!;
const type = (input: HTMLInputElement, value: string) => {
	input.value = value;
	input.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};

describe('UserDetails', () => {
	let app: ReturnType<typeof mount> | null = null;
	afterEach(() => {
		if (app) unmount(app);
		app = null;
		document.body.innerHTML = '';
		vi.clearAllMocks();
	});
	const open = async () => {
		app = mount(UserDetails, { target: document.body, props: { userId: 'u1' } });
		flushSync();
		await settle();
	};
	const ready = () => {
		api.applicant.mockResolvedValue({ ok: true, data: applicant });
		api.points.mockResolvedValue({ ok: true, data: points });
	};

	it('shows the onboarding stage, contact history and the club for the user', async () => {
		ready();
		await open();
		expect(api.applicant).toHaveBeenCalledWith('u1');
		expect(api.points).toHaveBeenCalledWith('u1');
		expect(document.querySelector('h1')?.textContent).toContain('Ana Roy');
		const onboarding = text('user-details-onboarding');
		expect(onboarding).toContain('Next: Needs');
		expect(onboarding).toContain('1 of 5 done');
		expect(onboarding).toContain('2 automatic reminders');
		expect(onboarding).toContain('Left a voicemail');
		expect(text('user-details-balance')).toContain('1,240 hugs');
		const club = text('user-details-club');
		expect(club).toContain('Paid care');
		expect(club).toContain('+20');
		expect(club).toContain('1 hour of care');
	});

	it('sends the reminder after a confirmation and says so in a toast', async () => {
		ready();
		api.remind.mockResolvedValue({ ok: true, data: {} });
		await open();
		section('user-details-remind')!.click();
		flushSync();
		button('Send reminder', document.querySelector('.modal')!).click();
		await settle();
		expect(api.remind).toHaveBeenCalledWith('u1');
		expect(toast.success).toHaveBeenCalledWith('Reminder sent to Ana Roy.');
	});

	it('logs a contact and reloads the history', async () => {
		ready();
		api.contact.mockResolvedValue({ ok: true, data: {} });
		await open();
		const form = section('user-details-contact')!;
		type(form.querySelector('input')!, 'Called back');
		form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		await settle();
		expect(api.contact).toHaveBeenCalledWith('u1', { method: 'phone', note: 'Called back' });
		expect(api.applicant).toHaveBeenCalledTimes(2);
	});

	it("adjusts the user's hugs by their email, refusing an empty reason", async () => {
		ready();
		api.adjust.mockResolvedValue({ ok: true, data: { userId: 'u1', balance: 1290 } });
		await open();
		const form = section('user-details-adjust')!;
		const [amount, reason] = form.querySelectorAll('input');
		type(amount!, '50');
		form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		await settle();
		expect(api.adjust).not.toHaveBeenCalled();
		expect(toast.error).toHaveBeenCalled();
		type(reason!, 'Welcome gift');
		form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		await settle();
		expect(api.adjust).toHaveBeenCalledWith({
			email: 'ana@x.test',
			points: 50,
			note: 'Welcome gift'
		});
		expect(api.points).toHaveBeenCalledTimes(2);
	});

	it('cancels a reward request after a confirmation', async () => {
		ready();
		api.resolve.mockResolvedValue({ ok: true, data: {} });
		await open();
		button('Cancel and return hugs', section('user-details-club')!).click();
		flushSync();
		button('Cancel and return hugs', document.querySelector('.modal')!).click();
		await settle();
		expect(api.resolve).toHaveBeenCalledWith('r1', { action: 'cancel', note: null });
	});

	it('keeps one half when the other is refused', async () => {
		api.applicant.mockResolvedValue({ ok: false, error: { code: 'FORBIDDEN' } });
		api.points.mockResolvedValue({ ok: true, data: { ...points, entries: [], redemptions: [] } });
		await open();
		expect(text('user-details-onboarding')).toContain('Your account can’t see this part.');
		expect(text('user-details-balance')).toContain('1,240 hugs');
		expect(section('user-details-adjust')).toBeNull();
	});
});

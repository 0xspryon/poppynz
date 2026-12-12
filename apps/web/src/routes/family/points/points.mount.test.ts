// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { getPoints, redeemPoints, toastSuccess, toastError } = vi.hoisted(() => ({
	getPoints: vi.fn(),
	redeemPoints: vi.fn(),
	toastSuccess: vi.fn(),
	toastError: vi.fn()
}));

vi.mock('$lib/api/points', () => ({ getPoints, redeemPoints }));
vi.mock('$lib/toast.svelte', () => ({
	toast: { success: toastSuccess, error: toastError, info: vi.fn() }
}));

import { onBalanceRead } from '$lib/points';
import FamilyPointsPage from './+page.svelte';

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const settle = async () => {
	for (let i = 0; i < 6; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};
const button = (label: string) =>
	[...document.querySelectorAll<HTMLButtonElement>('button')].find(
		(candidate) => candidate.textContent?.trim() === label
	);

const summary = (balance: number) => ({
	ok: true,
	data: {
		balance,
		entries: [
			{ id: 'e1', points: 20, kind: 'paid_hours', note: null, createdAt: '2026-12-05T10:00:00.000Z' }
		],
		redemptions: [],
		rewards: [{ key: 'care-hour', points: 500 }],
		rules: { pointsPerPaidHour: 10, settleDays: 7, referralBonusPoints: 200, referralQualifyingHours: 10, waitlistSignupPoints: 100, referralSignupPoints: 75, referralSignupLimit: 10, profileApprovedPoints: 50, profileFastPoints: 50, profileFastDays: 3 }
	}
});

afterEach(() => {
	vi.clearAllMocks();
	document.body.innerHTML = '';
});

describe('family points page', () => {
	it('shows the balance, the rules and the history, and blocks a reward it cannot afford', async () => {
		getPoints.mockResolvedValue(summary(120));
		const app = mount(FamilyPointsPage, { target: document.body });
		await settle();
		const shown = text();
		const redeemButton = button('380 more needed');
		unmount(app);

		expect(shown).toContain('120');
		expect(shown).toContain('10 hugs for every paid hour of care, added 7 days after the session.');
		expect(shown).toContain('200 bonus hugs when someone you invited reaches 10 paid hours of care.');
		expect(shown).toContain('100 welcome hugs if you joined the daycare waitlist before making your account.');
		expect(shown).toContain('1 hour of care');
		expect(shown).toContain('Paid care');
		expect(shown).toContain('+20');
		expect(redeemButton?.disabled).toBe(true);
		expect(redeemPoints).not.toHaveBeenCalled();
	});

	it('asks to confirm, then requests the reward and reloads', async () => {
		getPoints.mockResolvedValueOnce(summary(620)).mockResolvedValueOnce(summary(120));
		redeemPoints.mockResolvedValue({ ok: true, data: { redemption: {}, balance: 120 } });
		// What the header badge hears.
		const announced: Array<number> = [];
		const stop = onBalanceRead((balance) => announced.push(balance));
		const app = mount(FamilyPointsPage, { target: document.body });
		await settle();
		button('Redeem')?.click();
		flushSync();
		const dialog = text();
		[...document.querySelectorAll<HTMLButtonElement>('dialog button')]
			.find((candidate) => candidate.textContent?.trim() === 'Redeem')
			?.click();
		await settle();
		unmount(app);
		stop();

		expect(announced).toEqual([620, 120]);
		expect(dialog).toContain('Redeem 1 hour of care?');
		expect(dialog).toContain('This uses 500 hugs.');
		expect(redeemPoints).toHaveBeenCalledWith('care-hour');
		expect(toastSuccess).toHaveBeenCalledWith('Requested: 1 hour of care. We’ll be in touch.');
		expect(getPoints).toHaveBeenCalledTimes(2);
	});

	it('labels hugs taken back and says when the history was cut', async () => {
		const base = summary(10);
		getPoints.mockResolvedValue({
			ok: true,
			data: {
				...base.data,
				entries: [
					{ id: 'e2', points: -10, kind: 'paid_hours_reversal', note: null, createdAt: '2026-12-09T10:00:00.000Z' },
					...base.data.entries
				],
				entriesTruncated: true
			}
		});
		const app = mount(FamilyPointsPage, { target: document.body });
		await settle();
		const shown = text();
		unmount(app);

		expect(shown).toContain('Paid care changed: hugs taken back');
		expect(shown).toContain('−10');
		expect(shown).toContain('Showing the 2 most recent entries. Older ones still count in the balance.');
	});

	it('does not mention a cut when the whole history is shown', async () => {
		getPoints.mockResolvedValue(summary(120));
		const app = mount(FamilyPointsPage, { target: document.body });
		await settle();
		const note = document.querySelector('[data-testid="points-history-truncated"]');
		unmount(app);
		expect(note).toBeNull();
	});

	it('shows a toast when the points cannot be loaded', async () => {
		getPoints.mockResolvedValue({ ok: false, error: { code: 'POINTS_UNAVAILABLE', message: 'x' } });
		const app = mount(FamilyPointsPage, { target: document.body });
		await settle();
		unmount(app);
		expect(toastError).toHaveBeenCalledWith('Something went wrong. Please try again.');
	});
});

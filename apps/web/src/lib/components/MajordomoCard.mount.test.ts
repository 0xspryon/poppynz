// @vitest-environment jsdom
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const getMyMajordomo = vi.fn();
const fastTrackMajordomo = vi.fn();
vi.mock('$lib/api/majordomo', () => ({
	getMyMajordomo: () => getMyMajordomo(),
	fastTrackMajordomo: () => fastTrackMajordomo(),
	applyMajordomo: vi.fn()
}));

import MajordomoCard from './MajordomoCard.svelte';

const settle = async () => {
	await tick();
	await Promise.resolve();
	flushSync();
};

const KEYS = [
	'approved',
	'safety',
	'hours',
	'agreements',
	'credential',
	'call',
	'rating',
	'record',
	'tenure'
];

/** A helper still waiting out the tenure, with these unmet besides. */
const card = (
	fastTrack: { hugs: number; blockedBy: string | null },
	unmet: Array<string> = []
) => ({
	ok: true,
	data: {
		majordomo: null,
		progress: {
			checks: KEYS.map((key) => ({ key, met: key !== 'tenure' && !unmet.includes(key) })),
			eligible: false,
			paidHours: 100,
			agreements: 3,
			ratings: { count: 12, percentUp: 100 },
			fastTracked: false
		},
		fastTrack,
		targets: {
			paidHours: 100,
			agreements: 3,
			percentUp: 90,
			minRatings: 10,
			tenureDays: 90,
			cleanRecordDays: 180,
			pausePercentUp: 85,
			inactiveDays: 90,
			fastTrackHugs: 200,
			welcomeHugs: 200
		},
		commission: { standardPercent: 15, majordomoPercent: 12, respitePercent: 10 }
	}
});

const show = async (response: ReturnType<typeof card>) => {
	getMyMajordomo.mockResolvedValue(response);
	const app = mount(MajordomoCard, { target: document.body });
	await settle();
	return app;
};
const button = () =>
	document.querySelector<HTMLButtonElement>('[data-testid="majordomo-fast-track"]')!;
const blocked = () =>
	document.querySelector('[data-testid="majordomo-fast-track-blocked"]')?.textContent?.trim();

describe('MajordomoCard fast track', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		getMyMajordomo.mockReset();
		fastTrackMajordomo.mockReset();
	});

	it('is enabled when the wait is all that is left and the hugs are there', async () => {
		const app = await show(card({ hugs: 200, blockedBy: null }));
		expect(button().disabled).toBe(false);
		expect(blocked()).toBeUndefined();
		unmount(app);
	});

	it('is disabled, with the reason, when the helper has too few hugs', async () => {
		const app = await show(card({ hugs: 120, blockedBy: 'insufficient' }));
		expect(button().disabled).toBe(true);
		expect(blocked()).toBe('You have 120 of the 200 hugs this takes.');
		button().click();
		await settle();
		expect(fastTrackMajordomo).not.toHaveBeenCalled();
		unmount(app);
	});

	it('is disabled, with the reason, while another requirement is unmet', async () => {
		const app = await show(card({ hugs: 500, blockedBy: 'other_requirements' }, ['call']));
		expect(button().disabled).toBe(true);
		expect(blocked()).toBe('You can skip the wait once it’s the only requirement left.');
		unmount(app);
	});
});

// @vitest-environment jsdom
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const listAdminMajordomo = vi.fn();
const listHelperThumbsDown = vi.fn();
vi.mock('$lib/api/majordomo', () => ({
	listAdminMajordomo: () => listAdminMajordomo(),
	listHelperThumbsDown: (userId: string) => listHelperThumbsDown(userId),
	approveMajordomo: vi.fn(),
	declineMajordomo: vi.fn(),
	revokeMajordomo: vi.fn()
}));

import MajordomoBoard from './MajordomoBoard.svelte';

const settle = async () => {
	await tick();
	await Promise.resolve();
	flushSync();
};

const board = {
	ok: true,
	data: {
		applications: [],
		candidates: [],
		majordomos: [
			{
				userId: 'h1',
				name: 'Hana Helper',
				email: 'hana@x.test',
				status: 'active',
				pausedReason: null,
				appliedAt: null,
				approvedAt: '2026-12-01T00:00:00.000Z'
			}
		],
		targets: { paidHours: 100, welcomeHugs: 200 }
	}
};

describe('MajordomoBoard thumbs down', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		listAdminMajordomo.mockReset();
		listHelperThumbsDown.mockReset();
	});

	it('shows an admin a helper’s thumbs down with reason, note and whether it counts', async () => {
		listAdminMajordomo.mockResolvedValue(board);
		listHelperThumbsDown.mockResolvedValue({
			ok: true,
			data: {
				thumbsDown: [
					{
						ratingId: 'r1',
						reason: 'late',
						note: 'Forty minutes late.',
						ratedAt: '2026-12-10T18:00:00.000Z',
						sessionStartsAt: '2026-12-10T09:00:00.000Z',
						familyName: 'Priya Family',
						counted: true
					},
					{
						ratingId: 'r2',
						reason: 'no_show',
						note: null,
						ratedAt: '2026-12-08T18:00:00.000Z',
						sessionStartsAt: '2026-12-08T09:00:00.000Z',
						familyName: 'Sam Family',
						counted: false
					}
				]
			}
		});
		const app = mount(MajordomoBoard, { target: document.body });
		await settle();
		document.querySelector<HTMLButtonElement>('[data-testid="majordomo-thumbs-down"]')!.click();
		await settle();
		expect(listHelperThumbsDown).toHaveBeenCalledWith('h1');
		const dialog = document.querySelector('[data-testid="majordomo-thumbs-down-dialog"]')!;
		const text = dialog.textContent!.replace(/\s+/g, ' ');
		expect(text).toContain('Thumbs down for Hana Helper');
		expect(text).toContain('Late');
		expect(text).toContain('Forty minutes late.');
		expect(text).toContain('Priya Family');
		expect(text).toContain('Didn’t show up');
		expect(text.match(/Not counted/g)).toHaveLength(1);
		unmount(app);
	});
});

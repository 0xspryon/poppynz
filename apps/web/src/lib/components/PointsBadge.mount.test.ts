// @vitest-environment jsdom
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const navigated: Array<() => void> = [];
vi.mock('$app/navigation', () => ({
	afterNavigate: (callback: () => void) => navigated.push(callback)
}));
const getPoints = vi.fn();
vi.mock('$lib/api/points', () => ({ getPoints: () => getPoints() }));

import { announceBalance } from '$lib/points';
import PointsBadge from './PointsBadge.svelte';

const settle = async () => {
	await tick();
	await Promise.resolve();
	flushSync();
};

describe('PointsBadge', () => {
	afterEach(() => {
		document.body.innerHTML = '';
		navigated.length = 0;
		getPoints.mockReset();
	});

	it('shows the balance, links to Points and refreshes after each navigation', async () => {
		getPoints.mockResolvedValueOnce({ ok: true, data: { balance: 1250 } });
		const app = mount(PointsBadge, {
			target: document.body,
			props: { href: '/family/points' }
		});
		navigated.forEach((callback) => callback());
		await settle();
		const badge = document.querySelector<HTMLAnchorElement>('[data-testid="points-badge"]')!;
		expect(badge.getAttribute('href')).toBe('/family/points');
		expect(badge.textContent?.replace(/\s+/g, ' ')).toMatch(/1[,\s ]?250 hugs/);

		getPoints.mockResolvedValueOnce({ ok: true, data: { balance: 950 } });
		navigated.forEach((callback) => callback());
		await settle();
		expect(badge.textContent).toMatch(/950/);
		unmount(app);
	});

	it('takes a balance read elsewhere (after redeeming) without a navigation', async () => {
		getPoints.mockResolvedValueOnce({ ok: true, data: { balance: 620 } });
		const app = mount(PointsBadge, { target: document.body, props: { href: '/family/points' } });
		navigated.forEach((callback) => callback());
		await settle();
		announceBalance(120);
		flushSync();
		const badge = document.querySelector('[data-testid="points-badge"]')!;
		expect(badge.textContent).toMatch(/120/);
		expect(getPoints).toHaveBeenCalledTimes(1);
		unmount(app);
		// Unmounted: nothing listens any more.
		expect(() => announceBalance(5)).not.toThrow();
	});

	it('stays hidden when the balance cannot be loaded', async () => {
		getPoints.mockResolvedValueOnce({ ok: false, error: { code: 'UNAUTHORIZED' } });
		const app = mount(PointsBadge, { target: document.body, props: { href: '/x', compact: true } });
		navigated.forEach((callback) => callback());
		await settle();
		expect(document.querySelector('[data-testid="points-badge"]')).toBeNull();
		unmount(app);
	});
});

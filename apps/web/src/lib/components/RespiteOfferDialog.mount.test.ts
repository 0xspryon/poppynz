// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RespiteOfferDialog from './RespiteOfferDialog.svelte';

const item = {
	id: 'respite',
	name: 'Respite care',
	serviceType: 'respite',
	baseHourlyRateCents: 2000
} as never;
const experience = 'Two years supporting a child with autism at a day program.';

const render = (props: Record<string, unknown> = {}) => {
	const onsubmit = vi.fn();
	const app = mount(RespiteOfferDialog, {
		target: document.body,
		props: { item, experience, rateCents: 4000, onsubmit, oncancel: vi.fn(), ...props }
	});
	flushSync();
	return { app, onsubmit };
};
const warning = () => document.querySelector('[data-testid="respite-offer-edit-warning"]');
const retype = (value: string) => {
	const area = document.querySelector<HTMLTextAreaElement>('[data-testid="respite-experience"]')!;
	area.value = value;
	area.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};

afterEach(() => {
	document.body.innerHTML = '';
});

describe('RespiteOfferDialog', () => {
	it('warns that new wording hides a listed offer until it is approved again', () => {
		const { app } = render({ listed: true });
		expect(warning()).toBeNull();
		retype(`${experience} And a CYC diploma.`);
		expect(warning()?.textContent).toContain('until it’s approved again');
		// The same words (spaces aside) change nothing, so there is nothing to warn about.
		retype(`  ${experience} `);
		expect(warning()).toBeNull();
		unmount(app);
	});

	it('does not warn on an offer families cannot see yet', () => {
		const { app } = render({ listed: false });
		retype(`${experience} And a CYC diploma.`);
		expect(warning()).toBeNull();
		unmount(app);
	});

	it('shows the worked commission example only once the rate is known', () => {
		const first = render();
		expect(document.querySelector('[data-testid="respite-offer-fee"]')).toBeNull();
		unmount(first.app);
		document.body.innerHTML = '';
		const second = render({ commissionPercent: 10 });
		expect(document.querySelector('[data-testid="respite-offer-fee"]')?.textContent).toContain(
			'$72.00'
		);
		unmount(second.app);
	});
});

// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SubmitBlockersDialog from './SubmitBlockersDialog.svelte';

const dialog = () => document.querySelector('[data-testid="submit-blockers-dialog"]');

describe('SubmitBlockersDialog', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('renders nothing while closed', () => {
		const app = mount(SubmitBlockersDialog, {
			target: document.body,
			props: { open: false, role: 'family', blockers: [], onclose: () => {} }
		});
		const shown = dialog() !== null;
		unmount(app);
		expect(shown).toBe(false);
	});

	it('falls back to a general line when the server named nothing', () => {
		const app = mount(SubmitBlockersDialog, {
			target: document.body,
			props: { open: true, role: 'family', blockers: [], onclose: () => {} }
		});
		const text = dialog()?.textContent ?? '';
		const items = dialog()?.querySelectorAll('li').length;
		unmount(app);
		expect(text).toContain('Some required items are still missing');
		expect(items).toBe(0);
	});

	it('closes from the close button, a fix link and Escape', () => {
		const onclose = vi.fn();
		const app = mount(SubmitBlockersDialog, {
			target: document.body,
			props: { open: true, role: 'family', blockers: [{ kind: 'photo_missing' }], onclose }
		});
		const box = dialog()!;
		box
			.querySelector<HTMLAnchorElement>('a')!
			.addEventListener('click', (event) => event.preventDefault());
		box.querySelector<HTMLAnchorElement>('a')!.click();
		[...box.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Close')!.click();
		box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		flushSync();
		unmount(app);
		expect(onclose).toHaveBeenCalledTimes(3);
	});
});

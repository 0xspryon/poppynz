// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RejectDocumentDialog from './RejectDocumentDialog.svelte';

let app: ReturnType<typeof mount> | undefined;
const render = (props: { validForMonths?: number | null; ownWordsOnly?: boolean } = {}) => {
	const onconfirm = vi.fn();
	app = mount(RejectDocumentDialog, {
		target: document.body,
		props: {
			title: 'Reject Government ID',
			documentName: 'Government ID',
			validForMonths: null,
			onconfirm,
			oncancel: vi.fn(),
			...props
		}
	});
	flushSync();
	return onconfirm;
};
const submit = () => document.querySelector<HTMLButtonElement>('button[type=submit]')!;
const pick = (code: string) => {
	document.querySelector<HTMLInputElement>(`input[value=${code}]`)!.click();
	flushSync();
};
const write = (words: string) => {
	const field = document.querySelector('textarea')!;
	field.value = words;
	field.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};

describe('RejectDocumentDialog', () => {
	afterEach(() => {
		if (app) unmount(app);
		document.body.innerHTML = '';
	});

	it('needs a reason, and shows what the applicant will read', () => {
		const onconfirm = render();
		expect(submit().disabled).toBe(true);
		pick('wrong_document');
		expect(document.body.textContent).toContain("We're looking for your Government ID.");
		submit().click();
		expect(onconfirm).toHaveBeenCalledWith({ reasonCode: 'wrong_document', reason: '' });
	});

	it('asks for the admin’s own words for "other"', () => {
		const onconfirm = render();
		pick('other');
		expect(submit().disabled).toBe(true);
		write(' Page 2 is missing. ');
		submit().click();
		expect(onconfirm).toHaveBeenCalledWith({ reasonCode: 'other', reason: 'Page 2 is missing.' });
	});

	it('offers "too old" for record checks only', () => {
		render();
		expect(document.querySelector('input[value=too_old]')).toBeNull();
		unmount(app!);
		render({ validForMonths: 12 });
		expect(document.querySelector('input[value=too_old]')).not.toBeNull();
	});

	it('takes only words for a Credibled result', () => {
		const onconfirm = render({ ownWordsOnly: true });
		expect(document.querySelectorAll('input[type=radio]')).toHaveLength(0);
		write('Please contact us.');
		submit().click();
		expect(onconfirm).toHaveBeenCalledWith({ reasonCode: 'other', reason: 'Please contact us.' });
	});
});

// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UploadDocumentDialog from './UploadDocumentDialog.svelte';

const base = {
	documentTypeId: 'type-1',
	isOptional: true,
	isFetchable: false,
	credibledCheckTypeValue: null,
	validForMonths: null,
	status: 'missing',
	document: null
};
const firstAid = {
	...base,
	name: 'First Aid Certification',
	isSafetyGate: false,
	requiresExpiryDate: true,
	expiresAfterMonths: 36
} as never;
const policeCheck = {
	...base,
	name: 'Vulnerable Sector Check',
	isSafetyGate: true,
	requiresExpiryDate: true,
	expiresAfterMonths: 12
} as never;
const governmentId = {
	...base,
	name: 'Government ID',
	isSafetyGate: false,
	requiresExpiryDate: true,
	expiresAfterMonths: null
} as never;

const render = (target: never, onsubmit = vi.fn()) => {
	const app = mount(UploadDocumentDialog, {
		target: document.body,
		props: { target, onsubmit, oncancel: vi.fn() }
	});
	flushSync();
	return app;
};

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const dateInputs = () => [...document.querySelectorAll<HTMLInputElement>('input[type="date"]')];
const setValue = (input: HTMLInputElement, value: string) => {
	input.value = value;
	input.dispatchEvent(new Event('input', { bubbles: true }));
	flushSync();
};
const chooseFile = () => {
	const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
	Object.defineProperty(input, 'files', {
		value: [new File(['x'], 'doc.pdf', { type: 'application/pdf' })]
	});
	input.dispatchEvent(new Event('change', { bubbles: true }));
	flushSync();
};
const submitButton = () => document.querySelector<HTMLButtonElement>('button[type="submit"]')!;

describe('UploadDocumentDialog: expiry from the issue date', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('First Aid asks for the issue date and shows the expiry 3 years on', () => {
		const onsubmit = vi.fn();
		const app = render(firstAid, onsubmit);
		expect(dateInputs()).toHaveLength(1);
		expect(text()).toContain('The expiry is set 3 years after it.');
		chooseFile();
		setValue(dateInputs()[0]!, '2026-03-15');
		expect(text()).toContain('Expires');
		expect(text()).toContain('2029');
		expect(submitButton().disabled).toBe(false);
		submitButton().click();
		expect(onsubmit).toHaveBeenCalledWith(
			expect.objectContaining({ issuedOn: '2026-03-15', expiryDate: null })
		);
		unmount(app);
	});

	it('First Aid can take the date printed on the card instead', () => {
		const onsubmit = vi.fn();
		const app = render(firstAid, onsubmit);
		chooseFile();
		document.querySelector<HTMLInputElement>('[data-testid="expiry-override"]')!.click();
		flushSync();
		expect(dateInputs()).toHaveLength(2);
		// Within the type's 3 years from today.
		const printed = new Date();
		printed.setUTCFullYear(printed.getUTCFullYear() + 1);
		const day = printed.toISOString().slice(0, 10);
		setValue(dateInputs()[1]!, day);
		submitButton().click();
		expect(onsubmit.mock.calls[0]?.[0].expiryDate).toBe(new Date(day).toISOString());
		unmount(app);
	});

	it('does not send a First Aid expiry later than the certificate can run', () => {
		const onsubmit = vi.fn();
		const app = render(firstAid, onsubmit);
		chooseFile();
		document.querySelector<HTMLInputElement>('[data-testid="expiry-override"]')!.click();
		flushSync();
		setValue(dateInputs()[1]!, '2099-06-30');
		submitButton().click();
		// The date field's own limit stops the form.
		expect(dateInputs()[1]!.max).not.toBe('');
		expect(onsubmit).not.toHaveBeenCalled();
		unmount(app);
	});

	it('the police check no longer asks "Valid until"', () => {
		const app = render(policeCheck);
		expect(text()).not.toContain('Valid until ');
		expect(dateInputs()).toHaveLength(1);
		expect(text()).toContain('The expiry is set 12 months after it.');
		unmount(app);
	});

	it('links to the police portals for a Vulnerable Sector Check, and not for other documents', () => {
		const app = render(policeCheck);
		const links = [...document.querySelectorAll('[data-testid="vsc-police-links"] a')];
		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'https://www.tps.ca/services/police-record-checks/',
			'https://rec-check.peelpolice.ca/',
			'https://www.yrp.ca/reports-and-services/police-record-checks/vulnerable-sector-check'
		]);
		expect(links.every((link) => link.getAttribute('target') === '_blank')).toBe(true);
		unmount(app);
		const other = render(governmentId);
		expect(document.querySelector('[data-testid="vsc-police-links"]')).toBeNull();
		unmount(other);
	});

	it('a government ID still asks for the printed expiry', () => {
		const app = render(governmentId);
		expect(text()).toContain('Expiry date');
		chooseFile();
		setValue(dateInputs()[0]!, '2025-01-01');
		expect(submitButton().disabled).toBe(true);
		unmount(app);
	});
});

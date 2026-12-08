// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/api/safety-verification', () => ({
	addSafetyVerificationItem: vi.fn(),
	submitSafetyDocument: vi.fn()
}));
vi.mock('$lib/api/kyc-documents', () => ({ uploadKycDocument: vi.fn() }));
vi.mock('$lib/toast.svelte', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import DocumentChecklist from './DocumentChecklist.svelte';

const document_ = {
	documentTypeId: 'type-1',
	name: 'Criminal record check',
	isOptional: false,
	isFetchable: true,
	isSafetyGate: false,
	requiresExpiryDate: false,
	credibledCheckTypeValue: 'criminal_record',
	validForMonths: 12,
	status: 'missing',
	document: null
} as never;

const render = (checkListState: 'unpaid' | 'paying' | 'ordered' | 'closed') =>
	mount(DocumentChecklist, {
		target: document.body,
		props: {
			documents: [document_],
			queuedTypeIds: ['type-1'],
			checkListState,
			onchanged: vi.fn(async () => {}),
			oncheckList: vi.fn()
		}
	});

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';

describe('DocumentChecklist and a Credibled check list (UAT)', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	it('asks for payment while the check list is unpaid', () => {
		const app = render('unpaid');
		flushSync();
		expect(text()).toContain('On your check list — pay to start');
		expect(text()).toContain('Upload yourself');
		unmount(app);
	});

	it('no longer says "scheduled, waiting for payment" once the check is paid for', () => {
		const app = render('ordered');
		flushSync();
		expect(text()).not.toContain('pay to start');
		expect(text()).not.toContain('Upload yourself');
		expect(text()).toContain('With Credibled');
		expect(text()).toContain('Paid — see next step');
		unmount(app);
	});

	it('still lets the applicant upload a valid copy they hold once the check is paid for', () => {
		const app = render('ordered');
		flushSync();
		const button = [...document.querySelectorAll('button')].find((candidate) =>
			candidate.textContent?.includes('Already have one? Upload it')
		);
		expect(button).toBeDefined();
		button!.click();
		flushSync();
		// The check prints no expiry, so its issue date is asked for and bounded.
		expect(text()).toContain('counts for 12 months from the date it was issued');
		const issued = document.querySelector<HTMLInputElement>('input[type="date"][required]');
		expect(issued?.min).toMatch(/^\d{4}-\d{2}-\d{2}$/);
		unmount(app);
	});

	it('points at the payment while it is being confirmed', () => {
		const app = render('paying');
		flushSync();
		expect(text()).toContain('Payment in progress');
		expect(text()).toContain('Finish payment');
		unmount(app);
	});

	it('treats a past order as no list at all', () => {
		const app = render('closed');
		flushSync();
		expect(text()).toContain('Verify through Credibled');
		expect(text()).not.toContain('pay to start');
		unmount(app);
	});
});

describe('why a document was refused', () => {
	afterEach(() => {
		document.body.innerHTML = '';
	});

	const show = (overrides: Record<string, unknown>) => {
		const app = mount(DocumentChecklist, {
			target: document.body,
			props: {
				documents: [{ ...(document_ as object), ...overrides } as never],
				queuedTypeIds: [],
				onchanged: vi.fn(async () => {})
			}
		});
		flushSync();
		const shown = text();
		unmount(app);
		return shown;
	};

	it('shows the ready-made reason, or the admin’s own words', () => {
		const rejected = (reasonCode: string | null) =>
			show({
				status: 'rejected',
				document: { filename: 'a.pdf', source: 'upload', reason: 'Page 2 is missing.', reasonCode }
			});
		expect(rejected('too_old')).toContain('issued within the last 12 months');
		expect(rejected('other')).toContain('Page 2 is missing.');
		// Refused before there were codes.
		expect(rejected(null)).toContain('Page 2 is missing.');
	});

	it('shows why the last safety check was refused, and asks for another', () => {
		const shown = show({
			isSafetyGate: true,
			previousRejection: { reasonCode: 'unreadable', reason: 'x', validForMonths: 12 }
		});
		expect(shown).toContain('blurry or cut off');
		expect(shown).toContain('Rejected');
		expect(shown).toContain('Upload yourself');
	});
});

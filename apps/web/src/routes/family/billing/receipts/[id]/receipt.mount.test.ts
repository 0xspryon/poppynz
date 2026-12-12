// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { getCareReceipt, requestWorkerForm, toast } = vi.hoisted(() => ({
	getCareReceipt: vi.fn(),
	requestWorkerForm: vi.fn(),
	toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() }
}));

vi.mock('$lib/api/care-receipts', () => ({
	getCareReceipt,
	requestWorkerForm,
	downloadCareReceipt: vi.fn()
}));
vi.mock('$lib/toast.svelte', () => ({ toast }));
vi.mock('$app/state', () => ({ page: { params: { id: 'payment-1' } } }));

import ReceiptPage from './+page.svelte';

const text = () => document.body.textContent?.replace(/\s+/g, ' ') ?? '';
const settle = async () => {
	for (let i = 0; i < 6; i += 1) {
		await new Promise((resolve) => setTimeout(resolve));
		flushSync();
	}
};

const receipt = {
	number: 'RC-0000000042',
	paymentId: 'payment-1',
	bookingReference: 'contract-1',
	// Late evening on the 2nd in the contract's zone, already the 3rd in UTC.
	paidAt: '2026-11-03T02:30:00.000Z',
	paidOn: '2026-11-02',
	payerName: 'Priya Shah',
	helperName: 'Maria Tremblay',
	currency: 'CAD',
	lines: [],
	careCents: 8000,
	feeCents: 200,
	taxLines: [],
	taxCents: 26,
	carriedInCents: 0,
	totalCents: 8226,
	chargedCents: 8226,
	refunds: [],
	issuer: { name: 'Poppynz', address: 'Toronto', contact: 'support@poppynz.com' }
};

afterEach(() => {
	vi.clearAllMocks();
	document.body.innerHTML = '';
});

describe('care receipt page', () => {
	it('shows the payment day the receipt carries, not the viewer’s own', async () => {
		getCareReceipt.mockResolvedValue({ ok: true, data: { state: 'ready', receipt } });
		const app = mount(ReceiptPage, { target: document.body });
		await settle();
		const shown = text();
		unmount(app);

		expect(shown).toContain('Nov 2, 2026');
		expect(shown).not.toContain('Nov 3, 2026');
	});

	it('says "not found" only when the receipt does not exist', async () => {
		for (const code of ['CARE_RECEIPT_NOT_FOUND', 'INVALID_CARE_RECEIPT_INPUT']) {
			getCareReceipt.mockResolvedValue({ ok: false, error: { code, message: '' } });
			const app = mount(ReceiptPage, { target: document.body });
			await settle();
			const shown = text();
			unmount(app);
			document.body.innerHTML = '';

			expect(shown).toContain('We couldn’t find that receipt.');
		}
	});

	it('says to try again when the receipt could not be loaded just now', async () => {
		for (const error of [
			{ code: 'UNEXPECTED', message: 'offline', status: null },
			{ code: 'CARE_RECEIPT_UNAVAILABLE', message: '' },
			{ code: 'FORBIDDEN', message: '' }
		]) {
			getCareReceipt.mockResolvedValue({ ok: false, error });
			const app = mount(ReceiptPage, { target: document.body });
			await settle();
			const shown = text();
			unmount(app);
			document.body.innerHTML = '';

			expect(shown).toContain('The receipt couldn’t be loaded. Refresh the page to try again.');
			expect(shown).not.toContain('We couldn’t find that receipt.');
		}
	});

	it('tells a family that already asked for the worker form, without an error', async () => {
		getCareReceipt.mockResolvedValue({ ok: true, data: { state: 'ready', receipt } });
		requestWorkerForm.mockResolvedValue({
			ok: false,
			error: { code: 'WORKER_FORM_LIMIT_REACHED', message: '' }
		});
		const app = mount(ReceiptPage, { target: document.body });
		await settle();
		const input = document.querySelector<HTMLInputElement>('form input')!;
		input.value = 'Passport';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		flushSync();
		document
			.querySelector('form')!
			.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		await settle();
		unmount(app);

		expect(requestWorkerForm).toHaveBeenCalledWith('payment-1', 'Passport');
		expect(toast.info).toHaveBeenCalledTimes(1);
		expect(toast.error).not.toHaveBeenCalled();
	});
});

import { describe, expect, it } from 'vitest';
import { checkListStateOf } from './check-list-state';

const summary = (status: string, options: { basket?: number; paymentReceived?: boolean } = {}) =>
	({
		verification: { status, paymentReceived: options.paymentReceived ?? false },
		basket: Array.from({ length: options.basket ?? 1 }, (_, index) => ({ id: `item-${index}` }))
	}) as never;

describe('checkListStateOf', () => {
	it('is unpaid while the basket waits to be paid', () => {
		expect(checkListStateOf(summary('not_started'))).toBe('unpaid');
	});

	it('is paying until the payment is confirmed, then ordered', () => {
		expect(checkListStateOf(summary('payment_pending'))).toBe('paying');
		expect(checkListStateOf(summary('payment_pending', { paymentReceived: true }))).toBe(
			'ordered'
		);
	});

	it('is ordered while Credibled works on it', () => {
		for (const status of ['invited', 'in_progress', 'review_required']) {
			expect(checkListStateOf(summary(status))).toBe('ordered');
		}
	});

	it('is closed with nothing chosen, or once the order has a verdict', () => {
		expect(checkListStateOf(summary('not_started', { basket: 0 }))).toBe('closed');
		for (const status of ['verified', 'rejected', 'expired']) {
			expect(checkListStateOf(summary(status))).toBe('closed');
		}
	});

	it("reads the open order's own stage when a verdict sits beside it", () => {
		// An uploaded document is in review; the criminal record check is still
		// a basket to pay for, then an order Credibled is working on.
		const beside = (orderStatus: string) =>
			({ ...(summary('review_required') as object), orderStatus }) as never;
		expect(checkListStateOf(beside('not_started'))).toBe('unpaid');
		expect(checkListStateOf(beside('in_progress'))).toBe('ordered');
	});
});

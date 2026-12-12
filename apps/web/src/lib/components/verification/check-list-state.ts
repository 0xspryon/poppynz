/** Pure helpers over the safety-verification summary — kept apart from the
 * API module so component tests that mock the API calls keep them. */
import type { SafetyVerificationState } from '$lib/api/safety-verification';

/**
 * Where the applicant's Credibled check list stands, for the document rows:
 * `unpaid` (a basket waiting to be paid), `paying` (a payment started and not
 * yet confirmed), `ordered` (paid — Credibled is collecting it) or `closed`
 * (no list in play: nothing chosen, or the order already has its verdict).
 */
export type CheckListState = 'unpaid' | 'paying' | 'ordered' | 'closed';

export const checkListStateOf = (summary: SafetyVerificationState): CheckListState => {
	if (summary.basket.length === 0) return 'closed';
	// An open order's own stage wins over a verdict that sits beside it.
	switch (summary.orderStatus ?? summary.verification.status) {
		case 'not_started':
			return 'unpaid';
		case 'payment_pending':
			return summary.verification.paymentReceived ? 'ordered' : 'paying';
		case 'invited':
		case 'in_progress':
		case 'review_required':
			return 'ordered';
		default:
			return 'closed';
	}
};

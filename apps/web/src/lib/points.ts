/** Labels and error messages for Poppynz Points, shared by the member and admin screens. */
import { matchError } from '$lib/api/client';
import type { PointsError } from '$lib/api/points';
import { intlLocale } from '$lib/locale';
import { m } from '$lib/paraglide/messages';

export function pointsErrorMessage(error: PointsError): string {
	const retry = () => m.common_error_generic();
	return matchError(error, {
		POINTS_UNAVAILABLE: retry,
		POINTS_REWARD_UNAVAILABLE: () => m.points_error_reward_unavailable(),
		POINTS_INSUFFICIENT: () => m.points_error_insufficient(),
		POINTS_REDEMPTION_NOT_FOUND: () => m.points_error_request_not_found(),
		POINTS_REDEMPTION_ALREADY_HANDLED: () => m.points_error_already_handled(),
		POINTS_USER_NOT_FOUND: () => m.points_error_user_not_found(),
		POINTS_WOULD_GO_NEGATIVE: () => m.points_error_would_go_negative(),
		INVALID_POINTS_REDEMPTION: () => m.points_error_reward_unavailable(),
		INVALID_POINTS_RESOLUTION: retry,
		INVALID_POINTS_ADJUSTMENT: () => m.points_error_invalid_adjustment(),
		UNAUTHORIZED: () => m.points_error_signed_out(),
		FORBIDDEN: () => m.points_error_forbidden(),
		AUTH_PROVIDER_FAILED: retry,
		AUTH_ENTITY_LOOKUP_FAILED: retry,
		INTERNAL_SERVER_ERROR: retry,
		UNEXPECTED: retry
	});
}

export function rewardLabel(key: string): string {
	switch (key) {
		case 'care-hour':
			return m.points_reward_care_hour();
		case 'check-fee-credit':
			return m.points_reward_check_fee_credit();
		default:
			return key;
	}
}

export function rewardDescription(key: string): string {
	switch (key) {
		case 'care-hour':
			return m.points_reward_care_hour_desc();
		case 'check-fee-credit':
			return m.points_reward_check_fee_credit_desc();
		default:
			return '';
	}
}

export function entryLabel(kind: string): string {
	switch (kind) {
		case 'paid_hours':
			return m.points_entry_paid_hours();
		case 'paid_hours_reversal':
			return m.points_entry_paid_hours_reversal();
		case 'paid_hours_restored':
			return m.points_entry_paid_hours_restored();
		case 'referral_bonus':
			return m.points_entry_referral_bonus();
		case 'waitlist_signup':
			return m.points_entry_waitlist_signup();
		case 'referral_signup':
			return m.points_entry_referral_signup();
		case 'profile_approved':
			return m.points_entry_profile_approved();
		case 'profile_fast':
			return m.points_entry_profile_fast();
		case 'majordomo_welcome':
			return m.points_entry_majordomo_welcome();
		case 'majordomo_fast_track':
			return m.points_entry_majordomo_fast_track();
		case 'redemption':
			return m.points_entry_redemption();
		case 'redemption_refund':
			return m.points_entry_redemption_refund();
		default:
			return m.points_entry_adjustment();
	}
}

export function redemptionStatusLabel(status: string): string {
	switch (status) {
		case 'fulfilled':
			return m.points_status_fulfilled();
		case 'cancelled':
			return m.points_status_cancelled();
		default:
			return m.points_status_requested();
	}
}

/** Largest single admin adjustment, either way: the API's limit
 * (MAX_ADJUSTMENT_POINTS in @repo/points, which the web app can't import). */
export const MAX_ADJUSTMENT_POINTS = 10_000;

/** Why the admin's adjustment can't be sent, or null when it can. */
export function adjustmentProblem(points: number, note: string): string | null {
	if (!Number.isInteger(points) || points === 0 || note.trim().length < 3) {
		return m.points_error_invalid_adjustment();
	}
	if (Math.abs(points) > MAX_ADJUSTMENT_POINTS) {
		return m.points_error_adjustment_too_large({ max: formatPoints(MAX_ADJUSTMENT_POINTS) });
	}
	return null;
}

const balanceListeners = new Set<(balance: number) => void>();

/** The header badge listens here, so a balance read anywhere else (the
 * Points page after a reward is requested) shows there without a navigation. */
export function onBalanceRead(listener: (balance: number) => void) {
	balanceListeners.add(listener);
	return () => {
		balanceListeners.delete(listener);
	};
}

export function announceBalance(balance: number) {
	for (const listener of balanceListeners) listener(balance);
}

/** A points amount in the reader's language: "1,250" / "1 250". */
export const formatPoints = (points: number) => points.toLocaleString(intlLocale());

/** "+20" / "−500", with a real minus sign. */
export const signedPoints = (points: number) =>
	points > 0 ? `+${formatPoints(points)}` : `−${formatPoints(Math.abs(points))}`;

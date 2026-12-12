/** Labels and helpers for the admin onboarding page. */
import { matchError } from '$lib/api/client';
import type { AdminOnboardingError, ContactMethod, OnboardingApplicant } from '$lib/api/admin-onboarding';
import { intlLocale } from '$lib/locale';
import { m } from '$lib/paraglide/messages';

export function adminOnboardingErrorMessage(error: AdminOnboardingError): string {
	const retry = () => m.common_error_generic();
	return matchError(error, {
		ONBOARDING_UNAVAILABLE: retry,
		ONBOARDING_APPLICANT_NOT_FOUND: () => m.admin_onboarding_error_not_found(),
		ONBOARDING_UNSUBSCRIBED: () => m.admin_onboarding_error_unsubscribed(),
		ONBOARDING_BOUNCED: () => m.admin_onboarding_error_bounced(),
		ONBOARDING_NOTHING_TO_REMIND: () => m.admin_onboarding_error_nothing_to_remind(),
		ONBOARDING_REMINDER_SEND_FAILED: () => m.admin_onboarding_error_send_failed(),
		ONBOARDING_ALREADY_APPROVED: () => m.admin_onboarding_error_already_approved(),
		INVALID_ONBOARDING_CONTACT: () => m.admin_onboarding_error_invalid_contact(),
		UNAUTHORIZED: () => m.admin_onboarding_error_signed_out(),
		FORBIDDEN: () => m.admin_onboarding_error_forbidden(),
		AUTH_PROVIDER_FAILED: retry,
		AUTH_ENTITY_LOOKUP_FAILED: retry,
		INTERNAL_SERVER_ERROR: retry,
		UNEXPECTED: retry
	});
}

export function stepLabel(key: string): string {
	switch (key) {
		case 'profile':
			return m.admin_onboarding_step_profile();
		case 'needs':
			return m.admin_onboarding_step_needs();
		case 'safety_verification':
			return m.admin_onboarding_step_safety();
		case 'services':
			return m.admin_onboarding_step_services();
		case 'documents':
			return m.admin_onboarding_step_documents();
		case 'submit':
			return m.admin_onboarding_step_submit();
		case 'vetting':
			return m.admin_onboarding_step_vetting();
		case 'approval':
			return m.admin_onboarding_step_approval();
		case 'payouts':
			return m.admin_onboarding_step_payouts();
		default:
			return key;
	}
}

/** Where they are, in a word: their next step, or why there is none. */
export type StageFilter = 'all' | 'their_move' | 'our_move' | 'done' | 'no_profile';

export function stageKind(applicant: OnboardingApplicant): Exclude<StageFilter, 'all'> {
	if (applicant.stage === null) return 'no_profile';
	if (applicant.stage.complete) return 'done';
	return applicant.stage.nextStep === null ? 'our_move' : 'their_move';
}

/** Approved now, with a step back on them: a document that became required
 * after they were approved, or one that expired or was refused. */
export function approvedButOwes(applicant: OnboardingApplicant): boolean {
	return (
		stageKind(applicant) === 'their_move' &&
		applicant.stage!.steps.some((step) => step.key === 'approval' && step.status === 'done')
	);
}

/** Whether "Send reminder" can work: the API refuses banned, unsubscribed,
 * bounced and approved people, and anyone with nothing to do. */
export function canRemind(applicant: OnboardingApplicant): boolean {
	return (
		!applicant.banned &&
		!approvedButOwes(applicant) &&
		!applicant.reminders.unsubscribed &&
		!applicant.reminders.bounced &&
		stageKind(applicant) === 'their_move'
	);
}

export function stageText(applicant: OnboardingApplicant): string {
	if (approvedButOwes(applicant)) {
		return m.admin_onboarding_stage_approved_owes({ step: stepLabel(applicant.stage!.nextStep!) });
	}
	switch (stageKind(applicant)) {
		case 'no_profile':
			return m.admin_onboarding_stage_no_profile();
		case 'done':
			return m.admin_onboarding_stage_done();
		case 'our_move':
			return m.admin_onboarding_stage_our_move();
		case 'their_move':
			return m.admin_onboarding_stage_next({ step: stepLabel(applicant.stage!.nextStep!) });
	}
}

export function contactMethodLabel(method: ContactMethod | null): string {
	switch (method) {
		case 'phone':
			return m.admin_onboarding_method_phone();
		case 'text':
			return m.admin_onboarding_method_text();
		case 'email':
			return m.admin_onboarding_method_email();
		default:
			return m.admin_onboarding_method_other();
	}
}

const dayMs = 24 * 60 * 60 * 1000;

/** Whole days between two instants, never negative. */
export const daysBetween = (from: string, to: Date | string): number =>
	Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / dayMs));

/** "3.5 days" / "3,5 jours"; a dash when nobody has reached it yet. */
export function formatDays(days: number | null): string {
	if (days === null) return '—';
	return m.admin_onboarding_days({
		days: days.toLocaleString(intlLocale(), { maximumFractionDigits: 1 })
	});
}

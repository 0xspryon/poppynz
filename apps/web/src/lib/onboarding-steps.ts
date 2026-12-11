/**
 * How each getting-started step reads and where it leads. The API decides the
 * steps, their order and their status (`journey`); this module only maps a
 * step key to copy and a page, so the card, the sidebar badges and "Save &
 * continue" all send people to the same place.
 */
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import type { FamilyOnboardingState, OnboardingState } from '$lib/api/onboarding';
import { formatDate, reviewDueDate } from '$lib/date';
import { withHash, withQuery } from '$lib/nav';
import type {
	ApplicantRole,
	Journey,
	JourneyStepKey,
	JourneyStepStatus
} from '$lib/onboarding.svelte';
import { m } from '$lib/paraglide/messages';

export interface StepView {
	key: JourneyStepKey;
	status: JourneyStepStatus;
	title: string;
	detail: string;
	href: ResolvedPathname;
	cta: string;
}

/** The page the Getting started card lives on. */
export const landingHref = (role: ApplicantRole): ResolvedPathname =>
	role === 'family' ? resolve('/family/find') : resolve('/service-provider/dashboard');

/** The sidebar's Getting started entry: the landing page, card opened. */
export const gettingStartedHref = (role: ApplicantRole): ResolvedPathname =>
	withQuery(landingHref(role), OPEN_PARAM);

/** Query parameter that reopens a hidden card. */
export const OPEN_PARAM = 'getting-started';

export function stepHref(role: ApplicantRole, key: JourneyStepKey): ResolvedPathname {
	if (role === 'family') {
		switch (key) {
			case 'profile':
				return resolve('/family/profile');
			case 'needs':
				return resolve('/family/needs');
			case 'safety_verification':
				return resolve('/family/verification');
			default:
				return resolve('/family/approval');
		}
	}
	switch (key) {
		case 'profile':
			return resolve('/service-provider/profile');
		case 'services':
			return resolve('/service-provider/services');
		case 'documents':
			return resolve('/service-provider/verification');
		case 'vetting':
			// Asking for vouches and booking the call live on Verification.
			return withHash(resolve('/service-provider/verification'), 'vouches');
		case 'payouts':
			return resolve('/service-provider/payouts');
		default:
			// Approval lives in the Verification page's review section.
			return withHash(resolve('/service-provider/verification'), 'review');
	}
}

/** The sidebar item a step belongs to (its page, without any fragment). */
export const stepNavHref = (role: ApplicantRole, key: JourneyStepKey): string =>
	stepHref(role, key).split('#')[0];

const PROFILE_FIELD_LABELS: Record<string, () => string> = {
	photo: m.provider_dashboard_field_photo,
	firstName: m.provider_dashboard_field_first_name,
	lastName: m.provider_dashboard_field_last_name,
	phoneNumber: m.provider_dashboard_field_phone_number,
	location: m.provider_dashboard_field_location,
	shortBio: m.provider_dashboard_field_short_bio
};

/** "Still missing: Photo, Short bio" for a helper's unfinished profile. */
export const missingProfileText = (fields: ReadonlyArray<string>) =>
	m.provider_dashboard_still_missing({
		fields: fields.map((field) => PROFILE_FIELD_LABELS[field]?.() ?? field).join(', ')
	});

const approvalDetail = (
	status: JourneyStepStatus,
	submittedAt: string | null,
	approvedText: string
) => {
	switch (status) {
		case 'done':
			return approvedText;
		case 'in_review':
			return submittedAt
				? m.getting_started_approval_in_review({ date: formatDate(reviewDueDate(submittedAt)) })
				: m.getting_started_approval_in_review_undated();
		default:
			return m.getting_started_approval_locked();
	}
};

const submitDetail = (status: JourneyStepStatus, role: ApplicantRole) => {
	switch (status) {
		case 'done':
			return m.getting_started_submit_done();
		case 'locked':
			return m.getting_started_submit_locked();
		default:
			return role === 'family'
				? m.getting_started_submit_todo_family()
				: m.getting_started_submit_todo_helper();
	}
};

const submittedAtOf = (state: FamilyOnboardingState | OnboardingState) =>
	state.latestApprovalRequest?.status === 'submitted'
		? state.latestApprovalRequest.submittedAt
		: null;

function familyStep(
	key: JourneyStepKey,
	status: JourneyStepStatus,
	state: FamilyOnboardingState
): Omit<StepView, 'key' | 'status' | 'href'> {
	switch (key) {
		case 'profile':
			return {
				title: m.onboarding_step_location_title(),
				detail: m.onboarding_step_location_detail(),
				cta: m.onboarding_step_location_cta()
			};
		case 'needs':
			return {
				title: m.onboarding_step_needs_title(),
				detail:
					state.steps.needs.count > 0
						? m.onboarding_step_needs_count({ count: state.steps.needs.count })
						: m.onboarding_step_needs_empty(),
				cta: m.onboarding_step_needs_cta()
			};
		case 'safety_verification':
			return {
				title: m.onboarding_step_check_title(),
				detail:
					status === 'done'
						? m.onboarding_step_check_verified()
						: status === 'in_review'
							? m.onboarding_step_check_review()
							: m.onboarding_step_check_todo(),
				cta: m.onboarding_step_check_cta()
			};
		case 'submit':
			return {
				title: m.getting_started_submit_title(),
				detail: submitDetail(status, 'family'),
				cta: m.getting_started_submit_cta()
			};
		default:
			return {
				title: m.getting_started_approval_title(),
				detail: approvalDetail(
					status,
					submittedAtOf(state),
					m.getting_started_approval_done_family()
				),
				cta: m.getting_started_approval_cta()
			};
	}
}

function helperStep(
	key: JourneyStepKey,
	status: JourneyStepStatus,
	state: OnboardingState
): Omit<StepView, 'key' | 'status' | 'href'> {
	switch (key) {
		case 'profile': {
			const missing = state.steps.profile.missingFields;
			return {
				title: m.provider_dashboard_profile_title(),
				// UAT #21: say exactly what is still missing (it was the photo).
				detail:
					status !== 'done' && missing.length > 0
						? missingProfileText(missing)
						: m.provider_dashboard_profile_body(),
				cta: m.provider_dashboard_profile_cta_complete()
			};
		}
		case 'services':
			return {
				title: m.provider_dashboard_services_title(),
				detail: m.provider_dashboard_services_body(),
				cta: m.provider_dashboard_services_cta_add()
			};
		case 'documents': {
			const documents = state.steps.documents;
			return {
				title: m.provider_dashboard_identity_title(),
				detail:
					status === 'done'
						? m.getting_started_documents_done()
						: status === 'in_review'
							? m.getting_started_documents_in_review()
							: documents.requiredTotal > 1
								? m.provider_dashboard_documents_progress({
										submitted: documents.requiredSubmitted,
										total: documents.requiredTotal
									})
								: m.provider_dashboard_identity_body(),
				cta: m.provider_dashboard_identity_cta_upload()
			};
		}
		case 'vetting':
			return {
				title: m.getting_started_vetting_title(),
				detail:
					status === 'done' ? m.getting_started_vetting_done() : m.getting_started_vetting_body(),
				cta: m.getting_started_vetting_cta()
			};
		case 'submit':
			return {
				title: m.getting_started_submit_title(),
				detail: submitDetail(status, 'service-provider'),
				cta: m.getting_started_submit_cta()
			};
		case 'payouts':
			return {
				title: m.getting_started_payouts_title(),
				detail:
					status === 'done' ? m.getting_started_payouts_done() : m.getting_started_payouts_body(),
				cta: m.getting_started_payouts_cta()
			};
		default:
			return {
				title: m.getting_started_approval_title(),
				detail: approvalDetail(
					status,
					submittedAtOf(state),
					m.getting_started_approval_done_helper()
				),
				cta: m.getting_started_approval_cta()
			};
	}
}

export function stepViews(
	role: ApplicantRole,
	state: FamilyOnboardingState | OnboardingState
): Array<StepView> {
	return state.journey.steps.map(({ key, status }) => ({
		key,
		status,
		href: stepHref(role, key),
		...(role === 'family'
			? familyStep(key, status, state as FamilyOnboardingState)
			: helperStep(key, status, state as OnboardingState))
	}));
}

/** The shape of a sidebar item (`SidebarItem` in SidebarNav.svelte), restated
 * because plain TypeScript can't read a .svelte module's exports. */
interface NavItem {
	href: ResolvedPathname;
	label: string;
	icon: string;
	badge?: number | string;
	group?: string;
}

/**
 * The role's sidebar items with getting-started guidance applied, while
 * onboarding is unfinished: a Getting started entry first (showing "2/5"),
 * and a "To do" badge on the page of the next step — unless that item
 * already carries a more specific badge (e.g. a count of missing documents).
 */
export function withGettingStarted<T extends NavItem>(
	role: ApplicantRole,
	items: Array<T>,
	journey: Journey | null,
	/** The menu group the entry opens (the first item of that group follows it).
	 * Without one it goes first, in the first item's group. */
	group?: string
): Array<T | NavItem> {
	if (journey === null || journey.complete) return items;
	const nextHref = journey.nextStep ? stepNavHref(role, journey.nextStep) : null;
	const marked = items.map((item) =>
		item.href === nextHref && !item.badge ? { ...item, badge: m.nav_badge_todo() } : item
	);
	const at = group
		? Math.max(
				0,
				marked.findIndex((item) => item.group === group)
			)
		: 0;
	const entry: NavItem = {
		href: gettingStartedHref(role),
		label: m.nav_getting_started(),
		icon: 'la-tasks',
		badge: `${journey.completed}/${journey.total}`,
		// Sits in an existing group, so it doesn't open a section of its own.
		group: group ?? items[0]?.group
	};
	return [...marked.slice(0, at), entry, ...marked.slice(at)];
}

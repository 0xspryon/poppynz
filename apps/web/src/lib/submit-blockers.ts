/**
 * What still stops an applicant from submitting for review, as rows for the
 * "not ready to submit" dialog: the server's structured blockers, each with a
 * link to the page where it is fixed. The links are the getting-started card's
 * own (`stepHref`), so the dialog and the card always send people to the same
 * place.
 */
import type { ResolvedPathname } from '$app/types';
import type { ApprovalBlocker } from '$lib/components/verification/error-messages';
import type { ApplicantRole } from '$lib/onboarding.svelte';
import { stepHref } from '$lib/onboarding-steps';
import { m } from '$lib/paraglide/messages';

export interface SubmitBlockerRow {
	key: string;
	icon: string;
	text: string;
	/** Absent when there is nothing for the applicant to do but wait. */
	action?: { href: ResolvedPathname; label: string };
}

const documentsHref = (role: ApplicantRole) =>
	role === 'family' ? stepHref(role, 'safety_verification') : stepHref(role, 'documents');

export function submitBlockerRows(
	role: ApplicantRole,
	blockers: ReadonlyArray<ApprovalBlocker>
): Array<SubmitBlockerRow> {
	return blockers.map((blocker, index): SubmitBlockerRow => {
		const key = `${blocker.kind}-${index}`;
		switch (blocker.kind) {
			case 'photo_missing':
				return {
					key,
					icon: 'la-camera',
					text: m.submit_blockers_photo(),
					action: { href: stepHref(role, 'profile'), label: m.submit_blockers_action_photo() }
				};
			case 'document_missing':
				return {
					key,
					icon: 'la-file-upload',
					text: m.submit_blockers_document_missing({ name: blocker.name }),
					action: { href: documentsHref(role), label: m.submit_blockers_action_upload() }
				};
			case 'document_rejected':
				return {
					key,
					icon: 'la-redo-alt',
					text: m.submit_blockers_document_rejected({ name: blocker.name }),
					action: { href: documentsHref(role), label: m.submit_blockers_action_reupload() }
				};
			case 'document_expired':
				return {
					key,
					icon: 'la-redo-alt',
					text: m.submit_blockers_document_expired({ name: blocker.name }),
					action: { href: documentsHref(role), label: m.submit_blockers_action_reupload() }
				};
			case 'document_unreviewed':
				// Submitting accepts documents still in review, so the server does not
				// send this today; the shared blocker type allows it.
				return {
					key,
					icon: 'la-hourglass-half',
					text: m.submit_blockers_document_unreviewed({ name: blocker.name })
				};
			case 'vetting_incomplete':
				// Likewise not sent at submission (vetting follows it); only helpers
				// are vetted.
				return {
					key,
					icon: 'la-user-check',
					text: m.submit_blockers_vetting(),
					action:
						role === 'service-provider'
							? { href: stepHref(role, 'vetting'), label: m.getting_started_vetting_cta() }
							: undefined
				};
		}
	});
}

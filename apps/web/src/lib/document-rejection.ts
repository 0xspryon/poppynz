/** Why an admin refused a document. The sentences are the ones the "please
 * re-upload" mail uses (packages/mail/src/onboarding-templates.ts), so the
 * Documents page and the mail always say the same. */
import { m } from '$lib/paraglide/messages';

export const documentRejectionCodes = [
	'unreadable',
	'expired',
	'wrong_document',
	'name_mismatch',
	'too_old',
	'other'
] as const;
export type DocumentRejectionCode = (typeof documentRejectionCodes)[number];

/** What the admin picks from. */
export const documentRejectionLabel = (code: DocumentRejectionCode) =>
	({
		unreadable: m.doc_rejection_label_unreadable,
		expired: m.doc_rejection_label_expired,
		wrong_document: m.doc_rejection_label_wrong_document,
		name_mismatch: m.doc_rejection_label_name_mismatch,
		too_old: m.doc_rejection_label_too_old,
		other: m.doc_rejection_label_other
	})[code]();

/** What the applicant reads; the admin's own words when no code was picked. */
export const documentRejectionText = (rejection: {
	code: string | null;
	reason: string | null;
	name: string;
	validForMonths: number | null;
}): string => {
	const { code, reason, name, validForMonths } = rejection;
	switch (code) {
		case 'unreadable':
			return m.doc_rejection_unreadable();
		case 'expired':
			return m.doc_rejection_expired();
		case 'wrong_document':
			return m.doc_rejection_wrong_document({ name });
		case 'name_mismatch':
			return m.doc_rejection_name_mismatch();
		case 'too_old':
			return m.doc_rejection_too_old({ months: validForMonths ?? 12 });
		default:
			return reason ?? '';
	}
};

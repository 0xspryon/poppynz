import type { KycDocumentType } from '@repo/db';
import { safetyVerificationConfig } from '@repo/env';
import { Effect } from 'effect';
import { addMonths, toDateOnly } from './safety-verification';

// How long an uploaded document stays good enough to accept.
//
// A criminal record check has no expiry printed on it: it is a point-in-time
// result. Poppynz treats one as valid for the same window it gives a Credibled
// check (SAFETY_VERIFICATION_VALIDITY_MONTHS, measured from the issue date), so
// a helper who already holds a recent check can upload it instead of paying for
// a new one, and a stale one is refused at the door instead of at review.

/** The policy window, collapsing to the documented default rather than
 * surfacing a ConfigError into every route that reads it. */
export const documentValidityMonths = safetyVerificationConfig.pipe(
  Effect.map((policy) => policy.validityMonths),
  Effect.orElseSucceed(() => 12)
);

/** Criminal record checks, Canadian or international, ordered or uploaded. */
export const isCriminalRecordCheck = (type: Pick<KycDocumentType, 'credibledCheckTypeValue'>) =>
  type.credibledCheckTypeValue?.includes('criminal_record') ?? false;

/** Error texts the web matches to translate; keep them in step with
 * apps/web/src/lib/components/verification/error-messages.ts. */
export const issueDateRequiredMessage = 'Enter the date the check was issued.';
export const checkLapsedMessage = (months: number) =>
  `A criminal record check is valid for ${months} months from its issue date — this one has lapsed.`;

/** A typed expiry later than the document type's validity allows. */
export const expiryTooLateMessage = (months: number) =>
  `This document is valid for ${months} months from its issue date — check the expiry date.`;
/** No document we accept runs this long (a passport is 10 years). */
export const MAX_EXPIRY_YEARS = 15;
export const expiryTooFarMessage = 'Expiry date is too far in the future.';

/** Already translated on the web (verify_err_document_expired). */
export const documentExpiredMessage = 'The document has already expired — submit a current one.';

/** The date-only day a document stops counting, `months` after it was issued. */
export const validUntilFrom = (issuedOn: string, months: number): string =>
  toDateOnly(addMonths(new Date(`${issuedOn}T00:00:00.000Z`), months));

export type DocumentValidity =
  | { ok: true; expiryDate: Date | null }
  | { ok: false; message: string };

/**
 * Decides whether a document can be accepted and when it stops counting.
 *
 * For a criminal record check the issue date is required, must leave the
 * check inside the policy window, and sets the expiry — an earlier date the
 * applicant typed wins, never a later one.
 *
 * A type with its own `validityMonths` (First Aid: 36) works its expiry out
 * from the issue date when the applicant gave no expiry, so nobody has to
 * know the rule; a date they typed from the card wins. Every other type keeps
 * the expiry it was given (validated separately).
 */
export const resolveDocumentValidity = (input: {
  type: Pick<KycDocumentType, 'credibledCheckTypeValue' | 'validityMonths'>;
  issuedOn: string | null;
  expiryDate: Date | null;
  validityMonths: number;
  today: string;
}): DocumentValidity => {
  if (!isCriminalRecordCheck(input.type)) {
    const ownMonths = input.type.validityMonths;
    if (ownMonths === null) {
      return { ok: true, expiryDate: input.expiryDate };
    }
    if (input.expiryDate !== null) {
      // The card's own date wins, but it can't run past what the type allows:
      // counted from the issue date when given, from today otherwise.
      const latest = validUntilFrom(input.issuedOn ?? input.today, ownMonths);
      return toDateOnly(input.expiryDate) > latest
        ? { ok: false, message: expiryTooLateMessage(ownMonths) }
        : { ok: true, expiryDate: input.expiryDate };
    }
    if (!input.issuedOn) {
      return { ok: true, expiryDate: null };
    }
    const until = validUntilFrom(input.issuedOn, ownMonths);
    return until <= input.today
      ? { ok: false, message: documentExpiredMessage }
      : { ok: true, expiryDate: new Date(`${until}T00:00:00.000Z`) };
  }
  if (!input.issuedOn) {
    return { ok: false, message: issueDateRequiredMessage };
  }
  const validUntil = validUntilFrom(input.issuedOn, input.validityMonths);
  if (validUntil <= input.today) {
    return { ok: false, message: checkLapsedMessage(input.validityMonths) };
  }
  const policyExpiry = new Date(`${validUntil}T00:00:00.000Z`);
  return {
    ok: true,
    expiryDate:
      input.expiryDate !== null && input.expiryDate < policyExpiry ? input.expiryDate : policyExpiry
  };
};

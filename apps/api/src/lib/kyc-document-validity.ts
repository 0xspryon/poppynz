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

export type DocumentValidity =
  | { ok: true; expiryDate: Date | null }
  | { ok: false; message: string };

/**
 * Decides whether a document can be accepted and when it stops counting.
 *
 * Only criminal record checks are constrained here; every other type keeps
 * the expiry it was given (validated separately). For a criminal check the
 * issue date is required, must leave the check inside the policy window, and
 * sets the expiry — an earlier date the applicant typed wins, never a later
 * one.
 */
export const resolveDocumentValidity = (input: {
  type: Pick<KycDocumentType, 'credibledCheckTypeValue'>;
  issuedOn: string | null;
  expiryDate: Date | null;
  validityMonths: number;
  today: string;
}): DocumentValidity => {
  if (!isCriminalRecordCheck(input.type)) {
    return { ok: true, expiryDate: input.expiryDate };
  }
  if (!input.issuedOn) {
    return { ok: false, message: issueDateRequiredMessage };
  }
  const validUntil = toDateOnly(
    addMonths(new Date(`${input.issuedOn}T00:00:00.000Z`), input.validityMonths)
  );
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

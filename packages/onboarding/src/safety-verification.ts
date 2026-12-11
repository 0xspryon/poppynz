import { credibledCheckTypeLabel } from '@repo/credibled/check-types';
import type {
  CheckOrder,
  CheckOrderOutcome,
  CheckOrderWithItems,
  Payment,
  SafetyVerification,
  SafetyVerificationRole,
  SafetyVerificationStatus
} from '@repo/db';

// Pure safety-verification domain logic: what a record presents as, when it
// lapses, and what each audience is allowed to see. Kept free of Effect and of
// repositories so every rule here is directly unit-testable.

/**
 * Dates are stored as `date` columns and compared in UTC.
 *
 * UTC is ahead of every Canadian timezone, so a UTC "today" rolls over before
 * any local one — a verification therefore lapses slightly EARLY rather than
 * slightly late. For a safety gate that is the correct direction to be wrong
 * in, and it avoids inventing a single business timezone for a country that
 * spans six of them.
 */
export const toDateOnly = (at: Date): string => at.toISOString().slice(0, 10);

export const addMonths = (at: Date, months: number): Date => {
  const result = new Date(at.getTime());
  const targetMonth = result.getUTCMonth() + months;
  result.setUTCMonth(targetMonth);
  // Clamp Jan 31 + 1 month to Feb 28/29 rather than letting it roll into March.
  if (result.getUTCMonth() !== ((targetMonth % 12) + 12) % 12) {
    result.setUTCDate(0);
  }
  return result;
};

/** Credibled reports completion but never an expiry, so Path A's validity
 * window comes from policy. */
export const expiryFromCompletion = (completedAt: Date, validityMonths: number): string =>
  toDateOnly(addMonths(completedAt, validityMonths));

/**
 * What an applicant sees. Broader than the stored verdict: before there is a
 * verdict at all, a Credibled order has stages of its own, and the applicant
 * is shown those in the same vocabulary. The set is unchanged from when all of
 * it lived on one row, so nothing downstream has to learn a new word.
 */
export type ApplicantSafetyStatus =
  | 'not_started'
  | 'payment_pending'
  | 'invited'
  | 'in_progress'
  | SafetyVerificationStatus;

/**
 * Read-time expiry, mirroring how contracts present `ended`.
 *
 * A verified record past its expiry date presents as expired the moment it is
 * read, without waiting for the nightly sweep. That closes the window in which
 * a lapsed applicant would still pass the gate because cron hadn't run yet —
 * the sweep exists to send mail and settle the stored status, never to be the
 * thing that enforces expiry.
 */
export const presentedStatus = (
  record: Pick<SafetyVerification, 'status' | 'expiresOn'>,
  today: string
): SafetyVerificationStatus => {
  if (record.status === 'verified') {
    // A verification with no expiry date is treated as expired rather than as
    // valid forever. The approval path always sets one, so this only fires on
    // a corrupted or hand-edited row — and an unbounded verification is
    // exactly the failure a safety gate must not have.
    if (!record.expiresOn || record.expiresOn < today) {
      return 'expired';
    }
  }
  return record.status;
};

/** The single gate the rest of the app asks about. */
export const isVerified = (
  record: Pick<SafetyVerification, 'status' | 'expiresOn'> | null,
  today: string
): boolean => record !== null && presentedStatus(record, today) === 'verified';

/**
 * Kay, 2026-12-11: whether the helper holds a current, approved Vulnerable
 * Sector Check (a badge for families, and a Majordomo credential). For
 * helpers the safety-gate document is the VSC, which only ever arrives as an
 * upload (Credibled can't provide one), so a verified `uploaded_document`
 * verdict is exactly that. A Credibled criminal record check is not a VSC.
 */
export const hasVerifiedVulnerableSectorCheck = (
  verdict: Pick<SafetyVerification, 'status' | 'expiresOn' | 'route'> | null,
  today: string
) => verdict !== null && verdict.route === 'uploaded_document' && isVerified(verdict, today);

export const isTerminalStatus = (status: SafetyVerificationStatus): boolean =>
  status === 'verified' || status === 'rejected' || status === 'expired';

/**
 * An open order's stage in the applicant's vocabulary.
 *
 * Null for a finished order: its outcome, if it has one, is the verdict it
 * produced, and a failed or cancelled order presents as nothing at all —
 * exactly as a rejected verdict always has, since neither occupies the live
 * slot the applicant's page reads from.
 */
export const orderPresentedStatus = (
  order: Pick<CheckOrder, 'status'>
): ApplicantSafetyStatus | null => {
  switch (order.status) {
    case 'draft':
      return 'not_started';
    // Claimed-but-unconfirmed and paid-but-unplaced read the same to the
    // applicant: money is in motion and nothing is expected of them yet.
    case 'payment_pending':
    case 'paid':
      return 'payment_pending';
    case 'invited':
      return 'invited';
    case 'in_progress':
      return 'in_progress';
    default:
      return null;
  }
};

/** Everything the applicant-facing summary is assembled from. Any part may be
 * absent: no verdict yet, no order at all, or an order that was never paid. */
export type ApplicantSafetyState = {
  verification: SafetyVerification | null;
  /** The open order, or the one behind the verdict — whichever exists. */
  order: CheckOrder | null;
  payment: Payment | null;
};

/**
 * What the applicant sees about their own verification.
 *
 * Deliberately omits every field that could carry screening detail — no
 * report contents, no per-check scores, no reviewer identity. `decisionReason`
 * is included because an applicant is entitled to know why they were rejected,
 * and it is admin-authored prose rather than vendor data.
 */
export const toApplicantSummary = (state: ApplicantSafetyState, today: string) => {
  const { verification, order, payment } = state;

  const status: ApplicantSafetyStatus = verification
    ? presentedStatus(verification, today)
    : order
      ? (orderPresentedStatus(order) ?? 'not_started')
      : 'not_started';

  return {
    status,
    route: verification?.route ?? (order ? ('credibled' as const) : null),
    consentAt: (verification?.consentAt ?? order?.consentAt)?.toISOString() ?? null,
    issuedOn: verification?.issuedOn ?? null,
    expiresOn: verification?.expiresOn ?? null,
    decisionReason: verification?.decisionReason ?? null,
    // Only while the applicant still has something to do with it — and never
    // a real link when there is nothing in flight.
    applicationUrl:
      order && (order.status === 'invited' || order.status === 'in_progress')
        ? order.applicationUrl
        : null,
    // The money is in (UAT): an order Credibled has not placed yet still
    // reads `payment_pending`, but the applicant has paid and must not be
    // told we are still confirming it.
    paymentReceived:
      payment !== null && (payment.status === 'captured' || payment.status === 'authorised'),
    // What was actually charged, frozen at authorisation. A pending or
    // declined charge is not a cost the applicant has borne.
    cost:
      payment === null || payment.status === 'pending' || payment.status === 'failed'
        ? null
        : {
            amountCents: payment.amountCents,
            feeCents: payment.feeCents,
            taxCents: payment.taxCents,
            // Frozen per line ("HST (ON) 13%") for the receipt view.
            taxLines: payment.taxLines.map((line) => ({
              label: line.label,
              taxCents: line.taxCents
            })),
            totalCents: payment.totalCents,
            currency: 'CAD' as const
          }
  };
};

/**
 * What a reviewing administrator sees.
 *
 * Still not the report itself — that is fetched on demand from Credibled by a
 * separate authorised call and never cached into our storage. What's here is
 * the metadata needed to make a decision. Money is deliberately absent: what
 * an applicant paid has no bearing on whether they are safe.
 */
/**
 * Credibled's result on the order behind a verdict. Null for an uploaded
 * document, and for an order completed before results were recorded — the
 * report is then the only source.
 */
export const toCredibledResult = (order: CheckOrderWithItems | null) =>
  order?.outcome
    ? {
        outcome: order.outcome,
        score: order.credibledScore,
        checks: order.items.map((item) => ({
          label: credibledCheckTypeLabel(item.credibledCheckTypeValue),
          outcome: item.outcome,
          status: item.credibledStatus,
          score: item.credibledScore
        }))
      }
    : null;

// Adverse results first, then the ones a person has to read the report for;
// clean results and uploads last. Oldest first within a band.
const reviewPriority = (outcome: CheckOrderOutcome | null) =>
  outcome === 'not_cleared' ? 0 : outcome === 'inconclusive' ? 1 : 2;

export const byReviewPriority = <
  T extends { credibledResult: { outcome: CheckOrderOutcome } | null; createdAt: string }
>(
  left: T,
  right: T
) =>
  reviewPriority(left.credibledResult?.outcome ?? null) -
    reviewPriority(right.credibledResult?.outcome ?? null) ||
  left.createdAt.localeCompare(right.createdAt);

export const toAdminSummary = (
  record: SafetyVerification,
  today: string,
  order: CheckOrderWithItems | null = null
) => ({
  id: record.id,
  userId: record.userId,
  role: record.role,
  status: presentedStatus(record, today),
  storedStatus: record.status,
  route: record.route,
  checkOrderId: record.checkOrderId,
  // An order only ever produces a verdict once Credibled has finished with
  // it, so a linked order always has a report to open.
  hasCredibledCheck: record.checkOrderId !== null,
  // What Credibled concluded. Shown to inform the decision, never to make it.
  credibledResult: toCredibledResult(order),
  consentAt: record.consentAt?.toISOString() ?? null,
  consentPolicyVersion: record.consentPolicyVersion,
  issuingAuthority: record.issuingAuthority,
  documentNumber: record.documentNumber,
  filename: record.filename,
  issuedOn: record.issuedOn,
  expiresOn: record.expiresOn,
  reviewedBy: record.reviewedBy,
  reviewedAt: record.reviewedAt?.toISOString() ?? null,
  decisionReason: record.decisionReason,
  createdAt: record.createdAt.toISOString(),
  updatedAt: record.updatedAt.toISOString()
});

/**
 * The badge other users are allowed to see about somebody.
 *
 * A boolean and a date. Never the route, never a reason, never a document
 * number — a family looking at a helper learns that Poppynz verified them and
 * when it lapses, and nothing else.
 */
export const toPublicBadge = (
  record: Pick<SafetyVerification, 'status' | 'expiresOn'> | null,
  today: string
) => ({
  verified: isVerified(record, today),
  verifiedUntil: isVerified(record, today) ? (record?.expiresOn ?? null) : null
});

export const credibledAudienceForRole = (role: SafetyVerificationRole) =>
  role === 'family' ? ('family' as const) : ('service-provider' as const);

import type { ApprovalRequest } from '@repo/db';
import type { DocumentChecklistEntry } from './onboarding-checklist';

/**
 * The ordered getting-started journey for each applicant role: what the
 * checklist card, the sidebar's Getting started entry, the "To do" badges and
 * "Save & continue" all read, so they can never disagree about what comes
 * next. Every status is derived from real data, never from what was clicked.
 *
 * Statuses:
 *   - done:      nothing left for anyone to do
 *   - in_review: the applicant's part is done; we (or a check provider) owe
 *                a decision
 *   - todo:      the applicant has something to do
 *   - locked:    can't start until earlier steps are done or in review
 *
 * `nextStep` is the first `todo` step; null means the applicant is only
 * waiting on us (or is finished). Routes live in the web app, which maps each
 * key to its page.
 */
export type StepStatus = 'done' | 'in_review' | 'todo' | 'locked';

export type FamilyStepKey = 'profile' | 'needs' | 'safety_verification' | 'submit' | 'approval';
export type HelperStepKey =
  | 'profile'
  | 'services'
  | 'documents'
  | 'submit'
  | 'vetting'
  | 'approval'
  | 'payouts';

export type JourneyApproval = {
  /** A current (unexpired, unrevoked) approval exists. */
  approved: boolean;
  latestRequestStatus: ApprovalRequest['status'] | null;
};

export type Journey<K extends string> = {
  steps: Array<{ key: K; status: StepStatus }>;
  nextStep: K | null;
  completed: number;
  total: number;
  complete: boolean;
};

/** Required documents only: optional checks never hold anyone up. A rejected
 * document is back on the applicant, like a missing or expired one, except
 * that a missing one a paid background check will produce is already on its
 * way (the same waiver submitting applies). */
export const documentsStepStatus = (
  checklist: ReadonlyArray<
    Pick<DocumentChecklistEntry, 'documentTypeId' | 'isOptional' | 'status'>
  >,
  beingChecked: ReadonlySet<string> = new Set()
): StepStatus => {
  const required = checklist.filter((entry) => !entry.isOptional);
  const onApplicant = (entry: (typeof required)[number]) =>
    entry.status === 'rejected' ||
    entry.status === 'expired' ||
    (entry.status === 'missing' && !beingChecked.has(entry.documentTypeId));
  if (required.some(onApplicant)) return 'todo';
  return required.every((entry) => entry.status === 'approved') ? 'done' : 'in_review';
};

const doneIf = (complete: boolean): StepStatus => (complete ? 'done' : 'todo');

/**
 * Submitting stays a manual step. It unlocks once the application steps are
 * no longer on the applicant (done or in review); a rejected, lapsed or
 * revoked application makes it a `todo` again.
 */
const submitAndApproval = (
  applicationReady: boolean,
  approval: JourneyApproval
): { submit: StepStatus; approval: StepStatus } => {
  if (approval.approved) return { submit: 'done', approval: 'done' };
  if (approval.latestRequestStatus === 'submitted') {
    return { submit: 'done', approval: 'in_review' };
  }
  return { submit: applicationReady ? 'todo' : 'locked', approval: 'locked' };
};

const journeyOf = <K extends string>(steps: Array<{ key: K; status: StepStatus }>): Journey<K> => {
  const completed = steps.filter((step) => step.status === 'done').length;
  return {
    steps,
    nextStep: steps.find((step) => step.status === 'todo')?.key ?? null,
    completed,
    total: steps.length,
    complete: completed === steps.length
  };
};

const notOnApplicant = (status: StepStatus) => status === 'done' || status === 'in_review';

export const familyJourney = (input: {
  locationComplete: boolean;
  needsComplete: boolean;
  documents: StepStatus;
  approval: JourneyApproval;
}): Journey<FamilyStepKey> => {
  const profile = doneIf(input.locationComplete);
  const needs = doneIf(input.needsComplete);
  const review = submitAndApproval(
    [profile, needs, input.documents].every(notOnApplicant),
    input.approval
  );
  return journeyOf<FamilyStepKey>([
    { key: 'profile', status: profile },
    { key: 'needs', status: needs },
    { key: 'safety_verification', status: input.documents },
    { key: 'submit', status: review.submit },
    { key: 'approval', status: review.approval }
  ]);
};

/**
 * Vetting doesn't gate submitting: the admin video call that can stand in
 * for vouches is often booked after the application arrives. Payouts never
 * gate anything, but a helper isn't finished until they can be paid.
 */
export const helperJourney = (input: {
  profileComplete: boolean;
  servicesComplete: boolean;
  documents: StepStatus;
  vetted: boolean;
  payoutsReady: boolean;
  approval: JourneyApproval;
}): Journey<HelperStepKey> => {
  const profile = doneIf(input.profileComplete);
  const services = doneIf(input.servicesComplete);
  const review = submitAndApproval(
    [profile, services, input.documents].every(notOnApplicant),
    input.approval
  );
  return journeyOf<HelperStepKey>([
    { key: 'profile', status: profile },
    { key: 'services', status: services },
    { key: 'documents', status: input.documents },
    // Submitting comes first: vetting never gates it, and vouches or the
    // admin call usually happen while the application waits.
    { key: 'submit', status: review.submit },
    { key: 'vetting', status: doneIf(input.vetted) },
    { key: 'approval', status: review.approval },
    { key: 'payouts', status: doneIf(input.payoutsReady) }
  ]);
};

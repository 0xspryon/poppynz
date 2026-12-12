import { hasReadyPayoutAccount } from '@repo/billing';
import {
  ApprovalRepo,
  ApprovalRequestRepo,
  CheckOrderRepo,
  KycDocumentTypeRepo,
  ServiceNeededRepo,
  UserProfileRepo,
  type ApprovalRequest,
  type KycDocumentType,
  type SafeUserProfile
} from '@repo/db';
import type { MissingProfileField } from '@repo/mail';
import { journeyStepPaths } from '@repo/mail/journey-paths';
import { Effect } from 'effect';
import { loadOneHelperVetting, type HelperVetting } from './helper-vetting';
import { loadChecklistWithTypes, type DocumentChecklistEntry } from './onboarding-checklist';
import { paidCheckStatuses, type ApplicantRole } from './approval-readiness';

export const profileMissingFields = (
  profile: Pick<
    SafeUserProfile,
    'image' | 'firstName' | 'lastName' | 'phoneNumber' | 'latitude' | 'longitude' | 'shortBio'
  >
): Array<MissingProfileField> => {
  const missing: Array<MissingProfileField> = [];
  // Families decide from the photo first, so a helper's profile isn't
  // complete without one.
  if (!profile.image) missing.push('photo');
  if (!profile.firstName?.trim()) missing.push('firstName');
  if (!profile.lastName?.trim()) missing.push('lastName');
  if (!profile.phoneNumber?.trim()) missing.push('phoneNumber');
  if (!hasLocation(profile)) missing.push('location');
  if (!profile.shortBio?.trim()) missing.push('shortBio');
  return missing;
};

export const hasLocation = (profile: Pick<SafeUserProfile, 'latitude' | 'longitude'>) =>
  typeof profile.latitude === 'number' && typeof profile.longitude === 'number';

/** Document types covered by a Credibled check the applicant has paid for
 * and that has not finished yet (R11). */
export const documentTypesBeingChecked = (userId: string, role: ApplicantRole) =>
  Effect.gen(function* () {
    const orders = yield* CheckOrderRepo;
    const open = yield* orders.findOpen(userId, role);
    if (open === null || !(paidCheckStatuses as ReadonlyArray<string>).includes(open.status)) {
      return new Set<string>();
    }
    const items = yield* orders.listItems(open.id);
    // A check marked not applicable is no longer evidence on its way.
    return new Set(
      items.filter((item) => !item.notApplicableAt).map((item) => item.documentTypeId)
    );
  });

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
 * waiting on us (or is finished). The pages each step opens are in
 * `journeyStepPaths`, which the web app and the mails both use.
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
export const documentsOnApplicant = <
  T extends Pick<DocumentChecklistEntry, 'documentTypeId' | 'isOptional' | 'status'>
>(
  checklist: ReadonlyArray<T>,
  beingChecked: ReadonlySet<string> = new Set()
): Array<T> =>
  checklist.filter(
    (entry) =>
      !entry.isOptional &&
      (entry.status === 'rejected' ||
        entry.status === 'expired' ||
        (entry.status === 'missing' && !beingChecked.has(entry.documentTypeId)))
  );

export const documentsStepStatus = (
  checklist: ReadonlyArray<
    Pick<DocumentChecklistEntry, 'documentTypeId' | 'isOptional' | 'status'>
  >,
  beingChecked: ReadonlySet<string> = new Set()
): StepStatus => {
  if (documentsOnApplicant(checklist, beingChecked).length > 0) return 'todo';
  const required = checklist.filter((entry) => !entry.isOptional);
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

/** Where each step is done. The table lives with the mails, which the web
 * app can read without pulling in the database; every step must have a page. */
export { journeyStepPaths };
journeyStepPaths satisfies {
  family: Record<FamilyStepKey, string>;
  'service-provider': Record<HelperStepKey, string>;
};

/** Facts a caller listing many people has already read, so each journey
 * doesn't read them again: the document types (the same for everyone) and,
 * for a helper, their vetting (`loadHelperVetting` reads it for all at once). */
export type JourneyPreload = { types?: Array<KycDocumentType>; vetting?: HelperVetting };

/** What both journeys need besides their role-specific facts. */
const loadShared = (
  userId: string,
  role: 'family' | 'service-provider',
  preload: JourneyPreload = {}
) =>
  Effect.gen(function* () {
    const profiles = yield* UserProfileRepo;
    const approvals = yield* ApprovalRepo;
    const requests = yield* ApprovalRequestRepo;
    // The profile first: no profile means no journey, and the checklist
    // reuses it rather than reading it again.
    const profile = yield* profiles.findByUserId(userId);
    const types =
      preload.types ?? (yield* KycDocumentTypeRepo.pipe(Effect.flatMap((repo) => repo.listActive())));
    const [checklistResult, approval, latestRequest, beingChecked] = yield* Effect.all(
      [
        loadChecklistWithTypes(types, role)(userId, profile),
        approvals
          .findCurrentByUserId(userId)
          .pipe(Effect.catchTag('DBNotFoundError', () => Effect.succeed(null))),
        requests
          .findLatestByUserId(userId)
          .pipe(Effect.catchTag('DBNotFoundError', () => Effect.succeed(null))),
        documentTypesBeingChecked(userId, role)
      ],
      { concurrency: 'unbounded' }
    );
    return {
      profile,
      checklistResult,
      approval,
      latestRequest,
      beingChecked,
      journeyApproval: {
        approved: approval !== null,
        latestRequestStatus: latestRequest?.status ?? null
      } satisfies JourneyApproval
    };
  });

/**
 * A helper's journey and the facts it was built from: what the onboarding
 * endpoint shows and what the onboarding mails say. Fails with
 * DBNotFoundError when the helper has no profile.
 */
export const loadHelperJourney = (userId: string, preload: JourneyPreload = {}) =>
  Effect.gen(function* () {
    const [shared, vetting, payoutsReady] = yield* Effect.all(
      [
        loadShared(userId, 'service-provider', preload),
        preload.vetting ? Effect.succeed(preload.vetting) : loadOneHelperVetting(userId),
        // Same rule as the Payouts page and its sidebar badge: only an account
        // with the configured provider counts.
        hasReadyPayoutAccount(userId)
      ],
      { concurrency: 'unbounded' }
    );
    const { profile, checklistResult, beingChecked } = shared;
    const missingFields = profileMissingFields(profile);
    const journey = helperJourney({
      profileComplete: missingFields.length === 0,
      servicesComplete: checklistResult.services.length > 0,
      documents: documentsStepStatus(checklistResult.checklist, beingChecked),
      vetted: vetting.satisfied,
      payoutsReady,
      approval: shared.journeyApproval
    });
    return { ...shared, missingFields, vetting, payoutsReady, journey };
  });

/** A family's journey and the facts it was built from. Fails with
 * DBNotFoundError when the family has no profile. */
export const loadFamilyJourney = (userId: string, preload: JourneyPreload = {}) =>
  Effect.gen(function* () {
    const needsRepo = yield* ServiceNeededRepo;
    const [shared, needs] = yield* Effect.all(
      [loadShared(userId, 'family', preload), needsRepo.listByUserId(userId)],
      { concurrency: 'unbounded' }
    );
    const { profile, checklistResult, beingChecked } = shared;
    const locationComplete = hasLocation(profile);
    const journey = familyJourney({
      locationComplete,
      needsComplete: needs.length > 0,
      documents: documentsStepStatus(checklistResult.checklist, beingChecked),
      approval: shared.journeyApproval
    });
    return { ...shared, needs, locationComplete, journey };
  });

import { CheckOrderRepo, ServiceNeededRepo, UserProfileRepo, type SafeUserProfile } from '@repo/db';
import type { MissingProfileField, OnboardingNextStep } from '@repo/mail';
import { Effect } from 'effect';
import {
  paidCheckStatuses,
  submissionBlockers,
  waiveBlockersForChecksInProgress,
  type ApplicantRole,
  type ApprovalBlocker
} from './approval-readiness';
import { loadChecklist, type DocumentChecklistEntry } from './onboarding-checklist';

/**
 * The one step an applicant should do next, for the onboarding mails.
 *
 * Built from what submitting for review itself checks (`submissionBlockers`,
 * with paid Credibled checks waived), so a mail never sends somebody to a step
 * that is finished, and never says "ready" when submitting would be refused.
 * Optional and out-of-scope checks are never steps.
 */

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

const hasLocation = (profile: Pick<SafeUserProfile, 'latitude' | 'longitude'>) =>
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

export type OnboardingProgress = {
  next: OnboardingNextStep;
  /** Steps finished, out of all of them including submitting for review. */
  done: number;
  total: number;
};

export const onboardingProgress = (input: {
  role: ApplicantRole;
  profile: Parameters<typeof profileMissingFields>[0];
  checklist: ReadonlyArray<
    Pick<
      DocumentChecklistEntry,
      'documentTypeId' | 'name' | 'isOptional' | 'isSafetyGate' | 'status'
    >
  >;
  documentTypeIdsInProgress: ReadonlySet<string>;
  /** Services offered by a helper, or needed by a family. */
  servicesCount: number;
}): OnboardingProgress => {
  const { role, profile, checklist } = input;
  const owed = waiveBlockersForChecksInProgress(
    submissionBlockers({ role, profile, checklist, vetting: null }),
    input.documentTypeIdsInProgress
  ).filter(
    (blocker): blocker is Extract<ApprovalBlocker, { documentTypeId: string }> =>
      'documentTypeId' in blocker
  );
  const owedIds = new Set(owed.map((blocker) => blocker.documentTypeId));
  const required = checklist.filter((entry) => !entry.isOptional);
  const missingFields = profileMissingFields(profile);

  const documents = {
    complete: owed.length === 0,
    step: {
      key: 'documents',
      missing: owed.map((blocker) => blocker.name),
      submitted: required.length - owed.length,
      total: required.length,
      safetyCheckOnly: required.every(
        (entry) => entry.isSafetyGate || !owedIds.has(entry.documentTypeId)
      )
    }
  } as const;
  const services = input.servicesCount > 0;
  const steps: ReadonlyArray<{ complete: boolean; step: OnboardingNextStep }> =
    role === 'family'
      ? [
          { complete: hasLocation(profile), step: { key: 'location' } },
          { complete: services, step: { key: 'needs' } },
          documents
        ]
      : [
          { complete: missingFields.length === 0, step: { key: 'profile', missingFields } },
          documents,
          { complete: services, step: { key: 'services' } }
        ];

  return {
    next: steps.find((entry) => !entry.complete)?.step ?? { key: 'submit' },
    done: steps.filter((entry) => entry.complete).length,
    total: steps.length + 1
  };
};

/** `checklist` comes along for callers that also report on the documents. */
export const loadOnboardingProgress = (userId: string, role: ApplicantRole) =>
  Effect.gen(function* () {
    const profiles = yield* UserProfileRepo;
    const needs = yield* ServiceNeededRepo;
    const [profile, { checklist, services }, documentTypeIdsInProgress, needed] = yield* Effect.all(
      [
        profiles.findByUserId(userId),
        loadChecklist(userId, role),
        documentTypesBeingChecked(userId, role),
        role === 'family' ? needs.listByUserId(userId) : Effect.succeed([])
      ],
      { concurrency: 'unbounded' }
    );
    return {
      ...onboardingProgress({
        role,
        profile,
        checklist,
        documentTypeIdsInProgress,
        servicesCount: role === 'family' ? needed.length : services.length
      }),
      checklist
    };
  });

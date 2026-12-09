import type { OnboardingNextStep } from '@repo/mail';
import { Effect } from 'effect';
import type { ApplicantRole } from './approval-readiness';
import type { DocumentChecklistEntry } from './onboarding-checklist';
import {
  documentsOnApplicant,
  loadFamilyJourney,
  loadHelperJourney,
  type FamilyStepKey,
  type HelperStepKey,
  type Journey
} from './onboarding-journey';
import type { MissingProfileField } from '@repo/mail';

/**
 * What the onboarding mails say about where an applicant is: the getting-
 * started journey the app's card shows (`onboarding-journey.ts`), so a mail
 * always names the step the card names, and its counts are the card's.
 */

export type OnboardingProgress = {
  /** The first step on the applicant; null when only we have work to do. */
  next: OnboardingNextStep | null;
  /** The card's "X of Y complete". */
  done: number;
  total: number;
  /** Steps still on the applicant up to and including submitting. */
  remainingToSubmit: number;
  /** Whether "Submit for review" is the one thing left. */
  readyToSubmit: boolean;
};

type ProgressInput = {
  role: ApplicantRole;
  journey: Journey<FamilyStepKey> | Journey<HelperStepKey>;
  missingFields: ReadonlyArray<MissingProfileField>;
  checklist: ReadonlyArray<
    Pick<
      DocumentChecklistEntry,
      'documentTypeId' | 'name' | 'isOptional' | 'isSafetyGate' | 'status'
    >
  >;
  documentTypeIdsInProgress: ReadonlySet<string>;
};

const documentsStep = (input: ProgressInput): OnboardingNextStep => {
  const required = input.checklist.filter((entry) => !entry.isOptional);
  const owed = documentsOnApplicant(input.checklist, input.documentTypeIdsInProgress);
  return {
    key: 'documents',
    missing: owed.map((entry) => entry.name),
    submitted: required.length - owed.length,
    total: required.length,
    safetyCheckOnly: owed.every((entry) => entry.isSafetyGate)
  };
};

const mailStep = (
  input: ProgressInput,
  key: FamilyStepKey | HelperStepKey
): OnboardingNextStep | null => {
  switch (key) {
    case 'profile':
      return input.role === 'family'
        ? { key: 'location' }
        : { key: 'profile', missingFields: input.missingFields };
    case 'needs':
      return { key: 'needs' };
    case 'safety_verification':
    case 'documents':
      return documentsStep(input);
    case 'services':
      return { key: 'services' };
    case 'submit':
      return { key: 'submit' };
    case 'vetting':
      return { key: 'vetting' };
    case 'payouts':
      return { key: 'payouts' };
    case 'approval':
      // Never on the applicant.
      return null;
  }
};

export const onboardingProgress = (input: ProgressInput): OnboardingProgress => {
  const steps: ReadonlyArray<{ key: FamilyStepKey | HelperStepKey; status: string }> =
    input.journey.steps;
  const submitAt = steps.findIndex((step) => step.key === 'submit');
  const remainingToSubmit = steps
    .slice(0, submitAt + 1)
    .filter((step) => step.status === 'todo' || step.status === 'locked').length;
  const nextKey = input.journey.nextStep;
  return {
    next: nextKey === null ? null : mailStep(input, nextKey),
    done: input.journey.completed,
    total: input.journey.total,
    remainingToSubmit,
    readyToSubmit: nextKey === 'submit'
  };
};

/** The journey loaded for a mail. `checklist` comes along for callers that
 * also report on the documents; `submitted` says an application is with the
 * team. Fails with DBNotFoundError when the applicant has no profile. */
export const loadOnboardingProgress = (userId: string, role: ApplicantRole) =>
  Effect.gen(function* () {
    const loaded =
      role === 'family'
        ? { ...(yield* loadFamilyJourney(userId)), missingFields: [] }
        : yield* loadHelperJourney(userId);
    const { checklist } = loaded.checklistResult;
    return {
      ...onboardingProgress({
        role,
        journey: loaded.journey,
        missingFields: loaded.missingFields,
        checklist,
        documentTypeIdsInProgress: loaded.beingChecked
      }),
      checklist,
      approved: loaded.approval !== null,
      submitted: loaded.latestRequest?.status === 'submitted'
    };
  });

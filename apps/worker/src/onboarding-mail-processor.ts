import { zoneForLocation } from '@repo/calendar/lookup';
import {
  ApprovalRepo,
  ApprovalRequestRepo,
  OnboardingMailRepo,
  type DocumentAcceptance,
  type OnboardingReminderCandidate
} from '@repo/db';
import {
  Mailer,
  toMailLocale,
  type AfterAcceptance,
  type OnboardingReminderKind
} from '@repo/mail';
import { loadOnboardingProgress } from '@repo/onboarding';
import { Effect } from 'effect';
import { userMailLocale } from './mail-locale';

const hourMs = 60 * 60 * 1000;
const dayMs = 24 * hourMs;

/** Reminders go out between 10:00 and 10:59 where the applicant lives. */
const SEND_HOUR = 10;
const DEFAULT_ZONE = 'America/Toronto';
/** Any use of the app restarts this clock. */
export const REMINDER_INACTIVITY_MS = dayMs;
/** Two sends a whole number of days apart can be up to an hour short of it
 * (10:55, then 10:05), and one more when the clocks change. */
const slackMs = 2 * hourMs;

/** By how many were already sent: days since sign-up, and since the last one
 * so that somebody who comes back late still gets them spaced out. */
const schedule = [
  { kind: 'first', afterSignUpMs: 0, afterPreviousMs: 0 },
  { kind: 'second', afterSignUpMs: 3 * dayMs, afterPreviousMs: 2 * dayMs },
  { kind: 'last', afterSignUpMs: 7 * dayMs, afterPreviousMs: 4 * dayMs }
] as const satisfies ReadonlyArray<{
  kind: OnboardingReminderKind;
  afterSignUpMs: number;
  afterPreviousMs: number;
}>;

type Timing = Pick<
  OnboardingReminderCandidate,
  | 'role'
  | 'signedUpAt'
  | 'lastActiveAt'
  | 'remindersSent'
  | 'lastReminderAt'
  | 'readySentAt'
  | 'latitude'
  | 'longitude'
>;

export const isSendHour = (
  { latitude, longitude }: Pick<Timing, 'latitude' | 'longitude'>,
  now: Date
) => {
  const zone =
    (latitude !== null && longitude !== null ? zoneForLocation(latitude, longitude) : null) ??
    DEFAULT_ZONE;
  const hour = new Intl.DateTimeFormat('en-CA', {
    hour: 'numeric',
    hourCycle: 'h23',
    timeZone: zone
  }).format(now);
  return Number(hour) === SEND_HOUR;
};

/** Which reminder an applicant is due now, if any. */
export const dueReminder = (
  candidate: Timing,
  readyToSubmit: boolean,
  now: Date
): OnboardingReminderKind | null => {
  const step = schedule[candidate.remindersSent];
  if (!step || !isSendHour(candidate, now)) return null;
  if (now.getTime() - candidate.lastActiveAt.getTime() < REMINDER_INACTIVITY_MS) return null;
  const sinceSignUp = now.getTime() - candidate.signedUpAt.getTime();
  const sincePrevious = candidate.lastReminderAt
    ? now.getTime() - candidate.lastReminderAt.getTime()
    : Number.POSITIVE_INFINITY;
  // A helper with only the submit button left hears so once, in place of the
  // next reminder and without waiting for its day.
  if (
    readyToSubmit &&
    candidate.role === 'service-provider' &&
    candidate.readySentAt === null &&
    sincePrevious >= dayMs - slackMs
  ) {
    return 'ready';
  }
  return sinceSignUp >= step.afterSignUpMs && sincePrevious >= step.afterPreviousMs - slackMs
    ? step.kind
    : null;
};

const remind = (candidate: OnboardingReminderCandidate, now: Date, uiOrigin: string) =>
  Effect.gen(function* () {
    if (!isSendHour(candidate, now)) return 'skipped' as const;
    const progress = yield* loadOnboardingProgress(candidate.userId, candidate.role);
    const kind = dueReminder(candidate, progress.next.key === 'submit', now);
    if (kind === null) return 'skipped' as const;

    const repo = yield* OnboardingMailRepo;
    const mailer = yield* Mailer;
    // Claimed before sending: a rerun, or a second worker, finds it taken.
    const claimed = yield* repo.claimReminder(candidate, {
      now,
      inactiveSince: new Date(now.getTime() - REMINDER_INACTIVITY_MS),
      ready: kind === 'ready'
    });
    if (!claimed) return 'skipped' as const;

    yield* mailer
      .sendOnboardingReminder({
        email: candidate.email,
        kind,
        name: candidate.firstName?.trim() || candidate.name || null,
        role: candidate.role,
        step: progress.next,
        done: progress.done,
        total: progress.total,
        uiOrigin,
        unsubscribeLink: `${uiOrigin}/unsubscribe/${candidate.unsubscribeToken}`,
        unsubscribePostUrl: `${uiOrigin}/api/v1/unsubscribe/${candidate.unsubscribeToken}`,
        locale: toMailLocale(candidate.language),
        idempotencyKey: `onboarding-reminder-${candidate.userId}-${candidate.remindersSent + 1}`
      })
      .pipe(Effect.tapError(() => repo.releaseReminder(candidate)));
    return 'sent' as const;
  });

/**
 * Reminds applicants who have not submitted their profile, about the one step
 * they should do next. One person's failure is logged and tried again on the
 * next run; the others still get theirs.
 */
export const processOnboardingReminders = (now: Date, uiOrigin: string) =>
  Effect.gen(function* () {
    const repo = yield* OnboardingMailRepo;
    const candidates = yield* repo.listReminderCandidates(
      now,
      new Date(now.getTime() - REMINDER_INACTIVITY_MS)
    );
    const summary = { candidates: candidates.length, sent: 0, skipped: 0, failed: 0 };
    for (const candidate of candidates) {
      const outcome = yield* remind(candidate, now, uiOrigin).pipe(
        Effect.catchAll((error) =>
          Effect.logWarning(`onboarding reminder failed for user ${candidate.userId}`, error).pipe(
            Effect.as('failed' as const)
          )
        )
      );
      summary[outcome] += 1;
    }
    return summary;
  });

/** Acceptances wait this long for others, so one review is one mail. */
export const ACCEPTANCE_GROUPING_MS = hourMs;

const afterAcceptance = (userId: string, role: DocumentAcceptance['role']) =>
  Effect.gen(function* () {
    const approvals = yield* ApprovalRepo;
    const requests = yield* ApprovalRequestRepo;
    const approved = yield* approvals.findCurrentByUserId(userId).pipe(
      Effect.as(true),
      Effect.catchTag('DBNotFoundError', () => Effect.succeed(false))
    );
    if (approved) return { kind: 'approved' } satisfies AfterAcceptance;
    const progress = yield* loadOnboardingProgress(userId, role);
    const submitted = yield* requests.findSubmittedByUserId(userId).pipe(
      Effect.as(true),
      Effect.catchTag('DBNotFoundError', () => Effect.succeed(false))
    );
    // Something is owed (or submitting is): say what.
    if (!submitted || progress.next.key !== 'submit') {
      return { kind: 'next', step: progress.next } satisfies AfterAcceptance;
    }
    return progress.checklist.every((entry) => entry.isOptional || entry.status === 'approved')
      ? ({ kind: 'final_review' } satisfies AfterAcceptance)
      : ({ kind: 'in_review' } satisfies AfterAcceptance);
  });

const announce = (group: ReadonlyArray<DocumentAcceptance>, now: Date, uiOrigin: string) =>
  Effect.gen(function* () {
    const repo = yield* OnboardingMailRepo;
    const mailer = yield* Mailer;
    const { userId, role, email, name } = group[0]!;
    const after = yield* afterAcceptance(userId, role);
    const locale = yield* userMailLocale(userId);
    const claimed = yield* repo.claimAcceptances(group, now);
    if (claimed.length === 0) return 'skipped' as const;
    yield* mailer
      .sendDocumentsAccepted({
        email,
        name: name || null,
        role,
        documentNames: claimed.map((item) => item.documentName),
        after,
        uiOrigin,
        locale
      })
      .pipe(Effect.tapError(() => repo.releaseAcceptances(claimed)));
    return 'sent' as const;
  });

/** Tells applicants which of their uploads were accepted: one mail for
 * everything accepted within an hour of the first. */
export const processDocumentAcceptances = (now: Date, uiOrigin: string) =>
  Effect.gen(function* () {
    const repo = yield* OnboardingMailRepo;
    const groups = new Map<string, Array<DocumentAcceptance>>();
    for (const item of yield* repo.listUnannouncedAcceptances(now)) {
      const key = `${item.userId}:${item.role}`;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    const summary = { sent: 0, skipped: 0, failed: 0 };
    for (const group of groups.values()) {
      const first = Math.min(...group.map((item) => item.acceptedAt.getTime()));
      const outcome =
        now.getTime() - first < ACCEPTANCE_GROUPING_MS
          ? ('skipped' as const)
          : yield* announce(group, now, uiOrigin).pipe(
              Effect.catchAll((error) =>
                Effect.logWarning(
                  `document accepted mail failed for user ${group[0]!.userId}`,
                  error
                ).pipe(Effect.as('failed' as const))
              )
            );
      summary[outcome] += 1;
    }
    return summary;
  });

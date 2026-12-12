import {
  AdminOnboardingRepo,
  KycDocumentTypeRepo,
  type OnboardingApplicantRow,
  type OnboardingOutreachEntry
} from '@repo/db';
import { toMailLocale } from '@repo/mail';
import {
  loadFamilyJourney,
  loadHelperJourney,
  loadHelperVetting,
  loadOnboardingProgress,
  type JourneyPreload
} from '@repo/onboarding';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '../../../app-env';
import {
  authenticate,
  authErrorToResponse,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import { Mailer } from '@/api/lib/mailer';

// --- errors -------------------------------------------------------------------

export class AdminOnboardingRepoError extends Data.TaggedError('AdminOnboardingRepoError')<{
  cause: unknown;
}> {}
export class OnboardingApplicantNotFoundError extends Data.TaggedError(
  'OnboardingApplicantNotFoundError'
)<{ userId: string }> {}
export class OnboardingUnsubscribedError extends Data.TaggedError('OnboardingUnsubscribedError')<{
  userId: string;
}> {}
export class OnboardingBouncedError extends Data.TaggedError('OnboardingBouncedError')<{
  userId: string;
}> {}
export class OnboardingNothingToRemindError extends Data.TaggedError(
  'OnboardingNothingToRemindError'
)<{ userId: string }> {}
export class OnboardingAlreadyApprovedError extends Data.TaggedError(
  'OnboardingAlreadyApprovedError'
)<{ userId: string }> {}
export class OnboardingReminderSendError extends Data.TaggedError('OnboardingReminderSendError')<{
  cause: unknown;
}> {}
export class InvalidOnboardingContactError extends Data.TaggedError(
  'InvalidOnboardingContactError'
)<{ message: string }> {}

const mapRepoError = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.mapError((cause) => new AdminOnboardingRepoError({ cause })));

const USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

// --- lead time ----------------------------------------------------------------

const dayMs = 24 * 60 * 60 * 1000;

/** The milestones, in order. Lead time is measured between them. */
export const MILESTONES = ['signedUp', 'submitted', 'approved', 'firstCare'] as const;
export type Milestone = (typeof MILESTONES)[number];

const milestoneDate = (row: OnboardingApplicantRow, milestone: Milestone): Date | null => {
  switch (milestone) {
    case 'signedUp':
      return row.signedUpAt;
    case 'submitted':
      return row.submittedAt;
    case 'approved':
      return row.approvedAt;
    case 'firstCare':
      return row.firstCareAt;
  }
};

const median = (values: ReadonlyArray<number>): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

const round1 = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

/** The legs the page reports: each milestone to the next, and sign-up to
 * approval (the whole onboarding). */
export const LEGS: ReadonlyArray<{ key: string; from: Milestone; to: Milestone }> = [
  { key: 'signedUpToSubmitted', from: 'signedUp', to: 'submitted' },
  { key: 'submittedToApproved', from: 'submitted', to: 'approved' },
  { key: 'signedUpToApproved', from: 'signedUp', to: 'approved' },
  { key: 'approvedToFirstCare', from: 'approved', to: 'firstCare' }
];

/**
 * Median days for each leg, and how many people it is based on, for one role
 * and the people who signed up in a window (null: everyone). Someone counts
 * for a leg only once they reached both ends, so the median is of real lead
 * times, never of people still on their way (that is what `reached` shows).
 */
export const leadTimes = (
  rows: ReadonlyArray<OnboardingApplicantRow>,
  role: 'family' | 'service-provider',
  signedUpSince: Date | null
) => {
  const cohort = rows.filter(
    (row) =>
      row.role === role && !row.banned && (signedUpSince === null || row.signedUpAt >= signedUpSince)
  );
  const reached = Object.fromEntries(
    MILESTONES.map((milestone) => [
      milestone,
      cohort.filter((row) => milestoneDate(row, milestone) !== null).length
    ])
  ) as Record<Milestone, number>;
  const legs = LEGS.map(({ key, from, to }) => {
    const days = cohort.flatMap((row) => {
      const start = milestoneDate(row, from);
      const end = milestoneDate(row, to);
      return start && end && end >= start ? [(end.getTime() - start.getTime()) / dayMs] : [];
    });
    return { key, medianDays: round1(median(days)), count: days.length };
  });
  return { reached, legs };
};

export const leadTimeReport = (rows: ReadonlyArray<OnboardingApplicantRow>, now: Date) => {
  const since30 = new Date(now.getTime() - 30 * dayMs);
  return {
    family: { allTime: leadTimes(rows, 'family', null), last30Days: leadTimes(rows, 'family', since30) },
    serviceProvider: {
      allTime: leadTimes(rows, 'service-provider', null),
      last30Days: leadTimes(rows, 'service-provider', since30)
    }
  };
};

// --- list ---------------------------------------------------------------------

type StageStep = { key: string; status: 'done' | 'in_review' | 'todo' | 'locked' };

/** Where each person is on their journey. A person whose journey can't be
 * read (no profile yet) still shows, with no steps. */
export type ApplicantStage = {
  steps: Array<StageStep>;
  nextStep: string | null;
  completed: number;
  total: number;
  complete: boolean;
} | null;

export const stageOf = (row: OnboardingApplicantRow, preload: JourneyPreload = {}) =>
  Effect.gen(function* () {
    const { journey } =
      row.role === 'family'
        ? yield* loadFamilyJourney(row.userId, preload)
        : yield* loadHelperJourney(row.userId, preload);
    const stage: ApplicantStage = {
      steps: journey.steps as Array<StageStep>,
      nextStep: journey.nextStep as string | null,
      completed: journey.completed,
      total: journey.total,
      complete: journey.complete
    };
    return stage;
  }).pipe(Effect.catchAll(() => Effect.succeed(null as ApplicantStage)));

/**
 * Everyone's stage. What can be read once is: the document types (the same
 * for everyone) and every helper's vetting (two queries for all of them),
 * instead of once per person. The rest of a journey is still read per person.
 * If the shared read fails, each journey reads its own.
 */
export const stagesOf = (rows: ReadonlyArray<OnboardingApplicantRow>) =>
  Effect.gen(function* () {
    const helperIds = rows.filter((row) => row.role === 'service-provider').map((row) => row.userId);
    const shared = yield* Effect.all({
      types: KycDocumentTypeRepo.pipe(Effect.flatMap((repo) => repo.listActive())),
      vetting: loadHelperVetting(helperIds)
    }).pipe(Effect.catchAll(() => Effect.succeed(null)));
    return yield* Effect.forEach(
      rows,
      (row) =>
        stageOf(
          row,
          shared === null ? {} : { types: shared.types, vetting: shared.vetting.get(row.userId) }
        ),
      { concurrency: 4 }
    );
  });

const iso = (date: Date | null) => (date === null ? null : date.toISOString());

/** One person as the admin screens show them: who, where they are in getting
 * started, their milestone dates, reminders and outreach. */
const toApplicant = (row: OnboardingApplicantRow, stage: ApplicantStage) => ({
  userId: row.userId,
  name: [row.firstName, row.lastName].filter(Boolean).join(' ') || row.name || row.email,
  email: row.email,
  phoneNumber: row.phoneNumber,
  role: row.role,
  banned: row.banned,
  stage,
  dates: {
    signedUp: row.signedUpAt.toISOString(),
    lastActive: iso(row.lastActiveAt),
    submitted: iso(row.submittedAt),
    // The first approval; kept when it was later revoked.
    approved: iso(row.approvedAt),
    revoked: iso(row.revokedAt),
    firstCare: iso(row.firstCareAt)
  },
  reminders: {
    sent: row.remindersSent,
    last: iso(row.lastReminderAt),
    unsubscribed: row.unsubscribedAt !== null,
    bounced: row.bouncedAt !== null
  },
  outreach: { count: row.outreachCount, last: iso(row.lastOutreachAt) }
});

export const listOnboardingProgram = <R = never>(
  now: Date,
  loadStages: (
    rows: ReadonlyArray<OnboardingApplicantRow>
  ) => Effect.Effect<ReadonlyArray<ApplicantStage>, never, R>
) =>
  Effect.gen(function* () {
    const repo = yield* AdminOnboardingRepo;
    const rows = yield* repo.listApplicants().pipe((errors) => mapRepoError(errors));
    const stages = yield* loadStages(rows);
    return {
      applicants: rows.map((row, index) => toApplicant(row, stages[index] ?? null)),
      leadTimes: leadTimeReport(rows, now)
    };
  });

export const listOnboardingRouteProgram = (headers: Headers, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { onboarding: ['list'] })(authenticated);
    return yield* listOnboardingProgram(now, stagesOf);
  });

// --- one person's outreach history -----------------------------------------------

const toOutreachResponse = (entry: OnboardingOutreachEntry) => ({
  id: entry.id,
  kind: entry.kind,
  method: entry.method,
  note: entry.note,
  adminName: entry.adminName,
  createdAt: entry.createdAt.toISOString()
});

export const listOutreachProgram = (userId: string) =>
  Effect.gen(function* () {
    if (!USER_ID.test(userId)) {
      return yield* new OnboardingApplicantNotFoundError({ userId });
    }
    const repo = yield* AdminOnboardingRepo;
    const entries = yield* repo.listOutreach(userId).pipe((errors) => mapRepoError(errors));
    return { outreach: entries.map(toOutreachResponse) };
  });

export const listOutreachRouteProgram = (headers: Headers, userId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { onboarding: ['list'] })(authenticated);
    return yield* listOutreachProgram(userId);
  });

// --- one person (the Users page's details) -----------------------------------------

/** One family or helper with their outreach history: what the onboarding page
 * shows for them, for the admin Users page. */
export const applicantProgram = <R = never>(
  userId: string,
  loadStage: (row: OnboardingApplicantRow) => Effect.Effect<ApplicantStage, never, R>
) =>
  Effect.gen(function* () {
    if (!USER_ID.test(userId)) {
      return yield* new OnboardingApplicantNotFoundError({ userId });
    }
    const repo = yield* AdminOnboardingRepo;
    const row = yield* repo.findApplicant(userId).pipe((errors) => mapRepoError(errors));
    // Admins and accountants have no getting-started journey.
    if (row === null) return yield* new OnboardingApplicantNotFoundError({ userId });
    const stage = yield* loadStage(row);
    const entries = yield* repo.listOutreach(userId).pipe((errors) => mapRepoError(errors));
    return { applicant: toApplicant(row, stage), outreach: entries.map(toOutreachResponse) };
  });

export const applicantRouteProgram = (headers: Headers, userId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { onboarding: ['list'] })(authenticated);
    return yield* applicantProgram(userId, stageOf);
  });

// --- send a reminder now ---------------------------------------------------------

/**
 * Sends the person the getting-started mail about their next step, now. It is
 * the same mail the daily reminders send, and like them it is never sent to
 * someone who unsubscribed or whose address bounced. It does not use up one of
 * their three automatic reminders.
 */
type Progress = Effect.Effect.Success<ReturnType<typeof loadOnboardingProgress>>;

export const sendReminderProgram = <E, R>(input: {
  adminUserId: string;
  userId: string;
  uiOrigin: string;
  loadProgress: (
    userId: string,
    role: 'family' | 'service-provider'
  ) => Effect.Effect<
    Pick<Progress, 'next' | 'done' | 'total' | 'remainingToSubmit' | 'readyToSubmit' | 'approved'>,
    E,
    R
  >;
}) =>
  Effect.gen(function* () {
    const { adminUserId, userId, uiOrigin } = input;
    if (!USER_ID.test(userId)) {
      return yield* new OnboardingApplicantNotFoundError({ userId });
    }
    const repo = yield* AdminOnboardingRepo;
    const target = yield* repo.findReminderTarget(userId).pipe((errors) => mapRepoError(errors));
    if (target === null) return yield* new OnboardingApplicantNotFoundError({ userId });
    if (target.unsubscribedAt !== null) return yield* new OnboardingUnsubscribedError({ userId });
    if (target.bouncedAt !== null) return yield* new OnboardingBouncedError({ userId });

    const progress = yield* input.loadProgress(userId, target.role).pipe(
      Effect.mapError((cause): OnboardingNothingToRemindError | AdminOnboardingRepoError =>
        (cause as { _tag?: string })._tag === 'DBNotFoundError'
          ? new OnboardingNothingToRemindError({ userId })
          : new AdminOnboardingRepoError({ cause })
      )
    );
    // Nothing on them (waiting on our team, or finished): nothing to remind.
    if (progress.next === null) return yield* new OnboardingNothingToRemindError({ userId });
    // This mail is written for someone still applying. An approved person
    // who owes something (a newly required check) sees it in the app instead.
    if (progress.approved) return yield* new OnboardingAlreadyApprovedError({ userId });

    const unsubscribeToken =
      target.unsubscribeToken ??
      (yield* repo.ensureUnsubscribeToken(userId).pipe((errors) => mapRepoError(errors)));

    const mailer = yield* Mailer;
    yield* mailer
      .sendOnboardingReminder({
        email: target.email,
        kind: progress.readyToSubmit ? 'ready' : 'first',
        name: target.firstName?.trim() || target.name || null,
        role: target.role,
        step: progress.next,
        done: progress.done,
        total: progress.total,
        remaining: progress.remainingToSubmit,
        uiOrigin,
        unsubscribeLink: `${uiOrigin}/unsubscribe/${unsubscribeToken}`,
        unsubscribePostUrl: `${uiOrigin}/api/v1/unsubscribe/${unsubscribeToken}`,
        locale: toMailLocale(target.language),
        idempotencyKey: `onboarding-admin-reminder-${crypto.randomUUID()}`
      })
      .pipe(Effect.mapError((cause) => new OnboardingReminderSendError({ cause })));

    // Logged only once the mail went out: a failed send is not a contact.
    const entry = yield* repo
      .recordOutreach({ userId, adminUserId, kind: 'reminder_email', method: 'email', note: null })
      .pipe((errors) => mapRepoError(errors));

    return { outreach: toOutreachResponse(entry) };
  });

export const sendReminderRouteProgram = (headers: Headers, userId: string, uiOrigin: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { onboarding: ['contact'] })(authenticated);
    return yield* sendReminderProgram({
      adminUserId: user.id,
      userId,
      uiOrigin,
      loadProgress: loadOnboardingProgress
    });
  });

// --- log a contact ----------------------------------------------------------------

const ContactBody = Schema.Struct({
  method: Schema.Literal('phone', 'text', 'email', 'other'),
  note: Schema.optional(Schema.NullOr(Schema.String.pipe(Schema.maxLength(2000))))
});

export const logContactProgram = (input: { adminUserId: string; userId: string; body: unknown }) =>
  Effect.gen(function* () {
    const { adminUserId, userId } = input;
    if (!USER_ID.test(userId)) {
      return yield* new OnboardingApplicantNotFoundError({ userId });
    }
    const body = yield* Schema.decodeUnknown(ContactBody)(input.body).pipe(
      Effect.mapError(
        () =>
          new InvalidOnboardingContactError({
            message: 'Choose how you reached them; the note is at most 2000 characters.'
          })
      )
    );
    const repo = yield* AdminOnboardingRepo;
    const target = yield* repo.findReminderTarget(userId).pipe((errors) => mapRepoError(errors));
    if (target === null) return yield* new OnboardingApplicantNotFoundError({ userId });
    const note = body.note?.trim() || null;
    const entry = yield* repo
      .recordOutreach({ userId, adminUserId, kind: 'logged', method: body.method, note })
      .pipe((errors) => mapRepoError(errors));
    return { outreach: toOutreachResponse(entry) };
  });

export const logContactRouteProgram = (headers: Headers, userId: string, body: unknown) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { onboarding: ['contact'] })(authenticated);
    return yield* logContactProgram({ adminUserId: user.id, userId, body });
  });

// --- responses ----------------------------------------------------------------------

type ListError = Effect.Effect.Error<ReturnType<typeof listOnboardingRouteProgram>>;
type OutreachError = Effect.Effect.Error<ReturnType<typeof listOutreachRouteProgram>>;
type ApplicantError = Effect.Effect.Error<ReturnType<typeof applicantRouteProgram>>;
type SendError = Effect.Effect.Error<ReturnType<typeof sendReminderRouteProgram>>;
type ContactError = Effect.Effect.Error<ReturnType<typeof logContactRouteProgram>>;
export type AdminOnboardingError =
  | ListError
  | OutreachError
  | ApplicantError
  | SendError
  | ContactError;

const errorBody = <C extends string>(code: C, message: string) => ({ error: { code, message } });

const errorToResponse = (c: HonoContext<HonoEnv>, error: AdminOnboardingError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'AdminOnboardingRepoError':
      return c.json(
        errorBody('ONBOARDING_UNAVAILABLE', 'Onboarding data is unavailable right now.'),
        500
      );
    case 'OnboardingApplicantNotFoundError':
      return c.json(errorBody('ONBOARDING_APPLICANT_NOT_FOUND', 'No family or helper has that id.'), 404);
    case 'OnboardingUnsubscribedError':
      return c.json(
        errorBody('ONBOARDING_UNSUBSCRIBED', 'They unsubscribed from these emails.'),
        409
      );
    case 'OnboardingBouncedError':
      return c.json(errorBody('ONBOARDING_BOUNCED', 'Emails to this address bounce.'), 409);
    case 'OnboardingNothingToRemindError':
      return c.json(
        errorBody('ONBOARDING_NOTHING_TO_REMIND', 'They have nothing to do right now.'),
        409
      );
    case 'OnboardingAlreadyApprovedError':
      return c.json(
        errorBody(
          'ONBOARDING_ALREADY_APPROVED',
          'They are already approved; this email is for people still applying.'
        ),
        409
      );
    case 'OnboardingReminderSendError':
      return c.json(errorBody('ONBOARDING_REMINDER_SEND_FAILED', 'The email could not be sent.'), 502);
    case 'InvalidOnboardingContactError':
      return c.json(errorBody('INVALID_ONBOARDING_CONTACT', error.message), 400);
    default:
      return handleNever(c, error);
  }
};

const failureResponse = (c: HonoContext<HonoEnv>, cause: Cause.Cause<AdminOnboardingError>) => {
  const failure = Cause.failureOption(cause);
  return Option.isSome(failure)
    ? errorToResponse(c, failure.value)
    : c.json(errorBody('INTERNAL_SERVER_ERROR', 'Unexpected server error.'), 500);
};

export async function listOnboardingHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(listOnboardingRouteProgram(c.req.raw.headers, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function applicantHandler(c: HonoContext<HonoEnv>, userId: string) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(applicantRouteProgram(c.req.raw.headers, userId));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function listOutreachHandler(c: HonoContext<HonoEnv>, userId: string) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(listOutreachRouteProgram(c.req.raw.headers, userId));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function sendReminderHandler(
  c: HonoContext<HonoEnv>,
  userId: string,
  uiOrigin: string
) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(sendReminderRouteProgram(c.req.raw.headers, userId, uiOrigin));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data, 201),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function logContactHandler(c: HonoContext<HonoEnv>, userId: string) {
  const body = await c.req.json().catch(() => null);
  const exit = await c
    .get('runtime')
    .runPromiseExit(logContactRouteProgram(c.req.raw.headers, userId, body));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data, 201),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

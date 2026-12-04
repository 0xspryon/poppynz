import type { SqlError } from '@effect/sql/SqlError';
import {
  ApplicantInterviewRepo,
  PlatformSettingsRepo,
  platformSettingKeys,
  UserRepo
} from '@repo/db';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions,
  type UserAndSession
} from '@/api/lib/effect-auth';
import { loadOneHelperVetting } from '@/api/lib/helper-vetting';
import {
  currentOnboardingCallBookingUrl,
  MAX_BOOKING_URL_LENGTH,
  parseBookingUrl
} from '@/api/lib/onboarding-call';
import {
  parseJsonBody,
  requestValidationErrorToResponse,
  validateInput
} from '@/api/lib/schema-validator';

/**
 * Helper vetting (see `lib/helper-vetting.ts`): a helper is approved only once
 * two helpers, or a family and a helper, vouch for them — or an admin met
 * them on an onboarding video call.
 *
 *   GET    /helper-vetting/me                  the signed-in helper's status
 *   GET    /helper-vetting/settings            the booking link (admin)
 *   PUT    /helper-vetting/settings            change it (admin)
 *   POST   /helper-vetting/:userId/interview   "I met this helper on a call"
 *   DELETE /helper-vetting/:userId/interview   undo that (soft delete)
 *
 * The admin actions are governed by `approvalRequest: review`, the permission
 * that already decides who reviews applicants.
 */

export class HelperVettingRepoError extends Data.TaggedError('HelperVettingRepoError')<{
  cause: SqlError;
}> {}
/** The user is unknown or is not a helper — interviews only vet helpers. */
export class InterviewApplicantNotFoundError extends Data.TaggedError(
  'InterviewApplicantNotFoundError'
)<{}> {}

const invalidSettings = {
  code: 'INVALID_HELPER_VETTING_SETTINGS' as const,
  message: 'The booking link must be an https:// address.'
};
const invalidInterview = {
  code: 'INVALID_INTERVIEW_INPUT' as const,
  message: 'Invalid interview details.'
};

const BookingUrl = Schema.Trim.pipe(
  Schema.maxLength(MAX_BOOKING_URL_LENGTH),
  Schema.filter((value) => value === '' || parseBookingUrl(value) !== null)
);
export const UpdateHelperVettingSettingsInput = Schema.Struct({
  // An empty string or null clears the link.
  bookingUrl: Schema.NullOr(BookingUrl)
});
export const ConfirmInterviewInput = Schema.Struct({
  note: Schema.optional(Schema.NullOr(Schema.Trim.pipe(Schema.maxLength(1000))))
});

const mapRepoError = <A, R>(effect: Effect.Effect<A, SqlError, R>) =>
  effect.pipe(
    Effect.catchTag('SqlError', (cause) => Effect.fail(new HelperVettingRepoError({ cause })))
  );

/** User ids are opaque text (not UUIDs); an empty one names nobody. */
const isUserId = Schema.is(Schema.NonEmptyTrimmedString);

// ---------------------------------------------------------------------------
// The helper's own status

export const getMyVettingProgram = (userAndSession: UserAndSession) =>
  Effect.gen(function* () {
    // Families are not vetted this way: they get nothing to act on.
    if (userAndSession.user.role !== 'service-provider') {
      return { applies: false as const, vetting: null, bookingUrl: null };
    }
    const [vetting, { bookingUrl }] = yield* Effect.all(
      [loadOneHelperVetting(userAndSession.user.id), currentOnboardingCallBookingUrl],
      { concurrency: 'unbounded' }
    ).pipe((errors) => mapRepoError(errors));
    return { applies: true as const, vetting, bookingUrl };
  });

export const getMyVettingRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { vouch: ['read'] })(authenticated);
    return yield* getMyVettingProgram(userAndSession);
  });

// ---------------------------------------------------------------------------
// The booking link (admin)

const settingsResponse = (current: Effect.Effect.Success<typeof currentOnboardingCallBookingUrl>) => ({
  bookingUrl: current.bookingUrl,
  updatedAt: current.updatedAt?.toISOString() ?? null
});

export const getHelperVettingSettingsRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { approvalRequest: ['review'] })(authenticated);
    const current = yield* currentOnboardingCallBookingUrl.pipe((errors) => mapRepoError(errors));
    return settingsResponse(current);
  });

export const updateHelperVettingSettingsProgram = (actorUserId: string, bookingUrl: string | null) =>
  Effect.gen(function* () {
    const settings = yield* PlatformSettingsRepo;
    // A cleared link is stored as '' (the column is NOT NULL).
    yield* settings
      .set({
        key: platformSettingKeys.onboardingCallBookingUrl,
        value: bookingUrl ?? '',
        actorUserId
      })
      .pipe((errors) => mapRepoError(errors));
    const current = yield* currentOnboardingCallBookingUrl.pipe((errors) => mapRepoError(errors));
    return settingsResponse(current);
  });

export const updateHelperVettingSettingsRouteProgram = <E>(
  headers: Headers,
  body: Effect.Effect<unknown, E>
) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const actor = yield* requirePermissions(headers, { approvalRequest: ['review'] })(
      authenticated
    );
    const input = yield* validateInput(UpdateHelperVettingSettingsInput, invalidSettings)(
      yield* body
    );
    return yield* updateHelperVettingSettingsProgram(actor.user.id, input.bookingUrl || null);
  });

// ---------------------------------------------------------------------------
// "I met this helper on a video call" (admin)

const requireHelper = (userId: string) =>
  Effect.gen(function* () {
    if (!isUserId(userId)) return yield* Effect.fail(new InterviewApplicantNotFoundError());
    const users = yield* UserRepo;
    const target = yield* users.findById(userId).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.fail(new InterviewApplicantNotFoundError()),
        SqlError: (cause) => Effect.fail(new HelperVettingRepoError({ cause }))
      })
    );
    if (target.role !== 'service-provider') {
      return yield* Effect.fail(new InterviewApplicantNotFoundError());
    }
    return target;
  });

export const confirmInterviewProgram = (
  actorUserId: string,
  applicantUserId: string,
  note: string | null
) =>
  Effect.gen(function* () {
    yield* requireHelper(applicantUserId);
    const interviews = yield* ApplicantInterviewRepo;
    yield* interviews
      .confirm({ applicantUserId, confirmedByUserId: actorUserId, note: note || null })
      .pipe((errors) => mapRepoError(errors));
    return yield* loadOneHelperVetting(applicantUserId).pipe((errors) => mapRepoError(errors));
  });

export const undoInterviewProgram = (actorUserId: string, applicantUserId: string) =>
  Effect.gen(function* () {
    yield* requireHelper(applicantUserId);
    const interviews = yield* ApplicantInterviewRepo;
    // Undoing an interview that is already undone is a no-op, not an error.
    yield* interviews
      .undo({ applicantUserId, deletedByUserId: actorUserId })
      .pipe((errors) => mapRepoError(errors));
    return yield* loadOneHelperVetting(applicantUserId).pipe((errors) => mapRepoError(errors));
  });

export const confirmInterviewRouteProgram = <E>(
  headers: Headers,
  applicantUserId: string,
  body: Effect.Effect<unknown, E>
) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const actor = yield* requirePermissions(headers, { approvalRequest: ['review'] })(
      authenticated
    );
    const input = yield* validateInput(ConfirmInterviewInput, invalidInterview)(yield* body);
    return yield* confirmInterviewProgram(actor.user.id, applicantUserId, input.note ?? null);
  });

export const undoInterviewRouteProgram = (headers: Headers, applicantUserId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const actor = yield* requirePermissions(headers, { approvalRequest: ['review'] })(
      authenticated
    );
    return yield* undoInterviewProgram(actor.user.id, applicantUserId);
  });

// ---------------------------------------------------------------------------
// Responses

const updateSettingsFor = (c: HonoContext<HonoEnv>) =>
  updateHelperVettingSettingsRouteProgram(c.req.raw.headers, parseJsonBody(c, invalidSettings));
const confirmInterviewFor = (c: HonoContext<HonoEnv>) =>
  confirmInterviewRouteProgram(
    c.req.raw.headers,
    c.req.param('userId') ?? '',
    parseJsonBody(c, invalidInterview)
  );

export type HelperVettingRouteError =
  | Effect.Effect.Error<ReturnType<typeof getMyVettingRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof getHelperVettingSettingsRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof updateSettingsFor>>
  | Effect.Effect.Error<ReturnType<typeof confirmInterviewFor>>
  | Effect.Effect.Error<ReturnType<typeof undoInterviewRouteProgram>>;

const errorToResponse = (c: HonoContext<HonoEnv>, error: HelperVettingRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'InterviewApplicantNotFoundError':
      return c.json(
        { error: { code: 'HELPER_NOT_FOUND' as const, message: 'Helper was not found.' } },
        404
      );
    case 'HelperVettingRepoError':
      return c.json(
        {
          error: {
            code: 'HELPER_VETTING_UNAVAILABLE' as const,
            message: 'Unable to read or save helper vetting.'
          }
        },
        500
      );
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <T>(c: HonoContext<HonoEnv>, exit: Exit.Exit<T, HelperVettingRouteError>) =>
  Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) return errorToResponse(c, failure.value);
      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });

export async function getMyVettingHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(getMyVettingRouteProgram(c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function getHelperVettingSettingsHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(getHelperVettingSettingsRouteProgram(c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function updateHelperVettingSettingsHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(updateSettingsFor(c));
  return exitToResponse(c, exit);
}

export async function confirmInterviewHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(confirmInterviewFor(c));
  return exitToResponse(c, exit);
}

export async function undoInterviewHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(undoInterviewRouteProgram(c.req.raw.headers, c.req.param('userId') ?? ''));
  return exitToResponse(c, exit);
}

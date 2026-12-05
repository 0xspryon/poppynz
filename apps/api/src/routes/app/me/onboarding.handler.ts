import type { SqlError } from '@effect/sql/SqlError';
import {
  ApprovalRepo,
  ApprovalRequestRepo,
  type DBNotFoundError,
  SafetyVerificationRepo,
  ServiceNeededRepo,
  UserDismissalRepo,
  UserProfileRepo,
  type Approval,
  type ApprovalRequest,
  type SafeUserProfile
} from '@repo/db';
import { Cause, Data, Effect, Exit, Option } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions,
  type UserAndSession
} from '@/api/lib/effect-auth';
import { applicantRoleOf } from '@/api/lib/approval-gate';
import { loadChecklist } from '@/api/lib/onboarding-checklist';
import { isVerified, presentedStatus, toDateOnly } from '@/api/lib/safety-verification';

export class OnboardingRepoError extends Data.TaggedError('OnboardingRepoError')<{
  cause: SqlError;
}> {}
export class OnboardingProfileNotFoundError extends Data.TaggedError(
  'OnboardingProfileNotFoundError'
)<{}> {}
export class OnboardingRoleError extends Data.TaggedError('OnboardingRoleError')<{}> {}

const mapRepoError = <A, R>(effect: Effect.Effect<A, SqlError, R>) =>
  effect.pipe(Effect.mapError((cause) => new OnboardingRepoError({ cause })));

const nullOnNotFound = <A, R>(effect: Effect.Effect<A, SqlError | DBNotFoundError, R>) =>
  effect.pipe(
    Effect.catchTags({
      DBNotFoundError: () => Effect.succeed(null),
      SqlError: (cause) => Effect.fail(new OnboardingRepoError({ cause }))
    })
  );

const profileMissingFields = (profile: SafeUserProfile) => {
  const missing: Array<
    'photo' | 'firstName' | 'lastName' | 'phoneNumber' | 'location' | 'shortBio'
  > = [];
  // Families decide from the photo first, so a helper's profile isn't
  // complete without one.
  if (!profile.image) missing.push('photo');
  if (!profile.firstName?.trim()) missing.push('firstName');
  if (!profile.lastName?.trim()) missing.push('lastName');
  if (!profile.phoneNumber?.trim()) missing.push('phoneNumber');
  if (typeof profile.latitude !== 'number' || typeof profile.longitude !== 'number')
    missing.push('location');
  if (!profile.shortBio?.trim()) missing.push('shortBio');
  return missing;
};

const toApprovalSummary = (approval: Approval | null) =>
  approval
    ? {
        id: approval.id,
        approvalRequestId: approval.approvalRequestId,
        grantedAt: approval.createdAt.toISOString(),
        expiresAt: approval.expiresAt.toISOString()
      }
    : null;

const toRequestSummary = (request: ApprovalRequest | null) =>
  request
    ? {
        id: request.id,
        status: request.status,
        reason: request.reason,
        submittedAt: request.createdAt.toISOString(),
        reviewedAt: request.reviewedAt?.toISOString() ?? null
      }
    : null;

const ensureServiceProvider = <T extends { user: { role: string | null } }>(userAndSession: T) =>
  userAndSession.user.role === 'service-provider'
    ? Effect.succeed(userAndSession)
    : Effect.fail(new OnboardingRoleError());

const ensureFamily = <T extends { user: { role: string | null } }>(userAndSession: T) =>
  userAndSession.user.role === 'family'
    ? Effect.succeed(userAndSession)
    : Effect.fail(new OnboardingRoleError());

/** Either applicant role — approval history is the same shape for both. */
const ensureApplicant = <T extends { user: { role: string | null } }>(userAndSession: T) =>
  applicantRoleOf(userAndSession.user.role)
    ? Effect.succeed(userAndSession)
    : Effect.fail(new OnboardingRoleError());

export const getOnboardingProgram = (userAndSession: UserAndSession) =>
  Effect.gen(function* () {
    const provider = yield* ensureServiceProvider(userAndSession);
    const userId = provider.user.id;

    const profileRepo = yield* UserProfileRepo;
    const approvalRepo = yield* ApprovalRepo;
    const approvalRequestRepo = yield* ApprovalRequestRepo;

    const profile = yield* profileRepo.findByUserId(userId).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.fail(new OnboardingProfileNotFoundError()),
        SqlError: (cause) => Effect.fail(new OnboardingRepoError({ cause }))
      })
    );
    const [{ checklist, screening, services, warnings }, approval, latestRequest] =
      yield* Effect.all(
        [
          mapRepoError(loadChecklist(userId, 'service-provider')),
          nullOnNotFound(approvalRepo.findCurrentByUserId(userId)),
          nullOnNotFound(approvalRequestRepo.findLatestByUserId(userId))
        ],
        { concurrency: 'unbounded' }
      );

    const missingFields = profileMissingFields(profile);
    const requiredEntries = checklist.filter((entry) => !entry.isOptional);
    const requiredSubmitted = requiredEntries.filter(
      (entry) => entry.status !== 'missing' && entry.status !== 'expired'
    ).length;
    const profileComplete = missingFields.length === 0;
    const servicesComplete = services.length > 0;

    return {
      userId,
      firstName: profile.firstName,
      lastName: profile.lastName,
      // Three equal steps — profile, documents, services — each a third of
      // the bar, however many documents the documents step holds.
      progress: {
        completed:
          (profileComplete ? 1 : 0) +
          (requiredSubmitted === requiredEntries.length ? 1 : 0) +
          (servicesComplete ? 1 : 0),
        total: 3
      },
      steps: {
        profile: { complete: profileComplete, missingFields },
        documents: {
          complete: requiredSubmitted === requiredEntries.length,
          requiredSubmitted,
          requiredTotal: requiredEntries.length
        },
        services: { complete: servicesComplete, count: services.length }
      },
      documents: checklist,
      screening,
      approval: toApprovalSummary(approval),
      latestApprovalRequest: toRequestSummary(latestRequest),
      canSubmit: latestRequest?.status !== 'submitted',
      warnings
    };
  });

export const getOnboardingRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { profile: ['read'] })(authenticated);
    return yield* getOnboardingProgram(userAndSession);
  });

/** The family getting-started checklist: the same steps the welcome email
 * promises, with completion derived from real data. A saved location and at
 * least one registered need are what make the family findable; the safety
 * verification and an admin approval are what make them ELIGIBLE to be found
 * — nobody is discoverable, on either side, without both. */
export const getFamilyOnboardingProgram = (userAndSession: UserAndSession) =>
  Effect.gen(function* () {
    const family = yield* ensureFamily(userAndSession);
    const userId = family.user.id;

    const profileRepo = yield* UserProfileRepo;
    const needsRepo = yield* ServiceNeededRepo;
    const safetyRepo = yield* SafetyVerificationRepo;
    const approvalRepo = yield* ApprovalRepo;
    const approvalRequestRepo = yield* ApprovalRequestRepo;

    const dismissals = yield* UserDismissalRepo.pipe(
      Effect.flatMap((repo) => repo.listKeys(userId)),
      (errors) => mapRepoError(errors)
    );
    const [
      profile,
      needs,
      { checklist, screening, warnings },
      verification,
      approval,
      latestRequest
    ] = yield* Effect.all(
      [
        profileRepo.findByUserId(userId).pipe(
          Effect.catchTags({
            DBNotFoundError: () => Effect.fail(new OnboardingProfileNotFoundError()),
            SqlError: (cause) => Effect.fail(new OnboardingRepoError({ cause }))
          })
        ),
        mapRepoError(needsRepo.listByUserId(userId)),
        mapRepoError(loadChecklist(userId, 'family')),
        mapRepoError(safetyRepo.findLive(userId, 'family')),
        nullOnNotFound(approvalRepo.findCurrentByUserId(userId)),
        nullOnNotFound(approvalRequestRepo.findLatestByUserId(userId))
      ],
      { concurrency: 'unbounded' }
    );

    const locationComplete =
      typeof profile.latitude === 'number' && typeof profile.longitude === 'number';
    const needsComplete = needs.length > 0;
    const requiredEntries = checklist.filter((entry) => !entry.isOptional);
    const requiredSubmitted = requiredEntries.filter(
      (entry) => entry.status !== 'missing' && entry.status !== 'expired'
    ).length;
    const today = toDateOnly(new Date());
    const completed = (locationComplete ? 1 : 0) + (needsComplete ? 1 : 0) + requiredSubmitted;
    const total = 2 + requiredEntries.length;

    return {
      userId,
      firstName: profile.firstName,
      progress: { completed, total },
      // UAT #16: the getting-started pop-up shows only until the family
      // closes it (recorded server-side, so it holds across devices) or has
      // nothing left to do — finished every step, or already sent their
      // profile for review.
      welcome: {
        dismissed: dismissals.includes(FAMILY_WELCOME_KEY),
        show:
          !dismissals.includes(FAMILY_WELCOME_KEY) &&
          completed < total &&
          latestRequest === null &&
          approval === null
      },
      steps: {
        location: { complete: locationComplete },
        needs: { complete: needsComplete, count: needs.length },
        documents: {
          complete: requiredSubmitted === requiredEntries.length,
          requiredSubmitted,
          requiredTotal: requiredEntries.length
        }
      },
      documents: checklist,
      screening,
      // The gate itself, as the applicant is allowed to see it: submitted is
      // not verified, and only verified makes a family discoverable.
      safetyVerification: {
        status: verification ? presentedStatus(verification, today) : ('not_started' as const),
        verified: isVerified(verification, today),
        expiresOn: isVerified(verification, today) ? (verification?.expiresOn ?? null) : null
      },
      // Families go through the same approval as helpers once their documents
      // are in — the same fields the helper hub reads, so one approval page
      // serves both roles.
      approval: toApprovalSummary(approval),
      latestApprovalRequest: toRequestSummary(latestRequest),
      canSubmit: latestRequest?.status !== 'submitted',
      warnings
    };
  });

export const FAMILY_WELCOME_KEY = 'family-getting-started';

/** The family closed the getting-started pop-up. */
export const dismissFamilyWelcomeProgram = (userAndSession: UserAndSession) =>
  Effect.gen(function* () {
    const family = yield* ensureFamily(userAndSession);
    yield* UserDismissalRepo.pipe(
      Effect.flatMap((repo) => repo.dismiss(family.user.id, FAMILY_WELCOME_KEY)),
      (errors) => mapRepoError(errors)
    );
    return { dismissed: true as const };
  });

export const dismissFamilyWelcomeRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { profile: ['update'] })(
      authenticated
    );
    return yield* dismissFamilyWelcomeProgram(userAndSession);
  });

export const getFamilyOnboardingRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { profile: ['read'] })(authenticated);
    return yield* getFamilyOnboardingProgram(userAndSession);
  });

export const getOnboardingHistoryProgram = (userAndSession: UserAndSession) =>
  Effect.gen(function* () {
    const applicant = yield* ensureApplicant(userAndSession);
    const userId = applicant.user.id;

    const approvalRepo = yield* ApprovalRepo;
    const approvalRequestRepo = yield* ApprovalRequestRepo;
    const [requests, approvals] = yield* Effect.all(
      [
        mapRepoError(approvalRequestRepo.listByUserId(userId)),
        mapRepoError(approvalRepo.listByUserId(userId))
      ],
      { concurrency: 'unbounded' }
    );

    return {
      requests: requests.map((request) => ({
        id: request.id,
        status: request.status,
        reason: request.reason,
        submittedAt: request.createdAt.toISOString(),
        reviewedAt: request.reviewedAt?.toISOString() ?? null
      })),
      approvals: approvals.map((approval) => ({
        id: approval.id,
        approvalRequestId: approval.approvalRequestId,
        status: approval.status,
        reason: approval.reason,
        grantedAt: approval.createdAt.toISOString(),
        expiresAt: approval.expiresAt.toISOString(),
        // A rejected status on an approval means it was revoked; updatedAt is
        // when that happened.
        revokedAt: approval.status === 'rejected' ? approval.updatedAt.toISOString() : null
      }))
    };
  });

export const getOnboardingHistoryRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { profile: ['read'] })(authenticated);
    return yield* getOnboardingHistoryProgram(userAndSession);
  });

export type OnboardingRouteError =
  | Effect.Effect.Error<ReturnType<typeof getOnboardingRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof getFamilyOnboardingRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof getOnboardingHistoryRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof dismissFamilyWelcomeRouteProgram>>;

const onboardingErrorToResponse = (c: HonoContext<HonoEnv>, error: OnboardingRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'OnboardingRoleError':
      return c.json(
        {
          error: {
            code: 'ONBOARDING_ROLE_FORBIDDEN' as const,
            message: "Onboarding state is not available for this account's role."
          }
        },
        403
      );
    case 'OnboardingProfileNotFoundError':
      return c.json(
        { error: { code: 'PROFILE_NOT_FOUND' as const, message: 'Profile was not found.' } },
        404
      );
    case 'OnboardingRepoError':
      return c.json(
        {
          error: {
            code: 'ONBOARDING_LOOKUP_FAILED' as const,
            message: 'Unable to load onboarding state.'
          }
        },
        500
      );
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <T>(c: HonoContext<HonoEnv>, exit: Exit.Exit<T, OnboardingRouteError>) =>
  Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) {
        return onboardingErrorToResponse(c, failure.value);
      }

      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });

export async function getOnboardingHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(getOnboardingRouteProgram(headers));
  return exitToResponse(c, exit);
}

export async function getFamilyOnboardingHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(getFamilyOnboardingRouteProgram(headers));
  return exitToResponse(c, exit);
}

export async function getOnboardingHistoryHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(getOnboardingHistoryRouteProgram(headers));
  return exitToResponse(c, exit);
}

export async function dismissFamilyWelcomeHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(dismissFamilyWelcomeRouteProgram(c.req.raw.headers));
  return exitToResponse(c, exit);
}

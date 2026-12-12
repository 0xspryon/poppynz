/**
 * Majordomo (Kay, 2026-12-11): the top helper title, for everyone. Helpers
 * see their progress and can spend hugs to skip the tenure wait; admins see
 * who qualifies and approve each one (which pays welcome hugs). New
 * contracts with an active Majordomo are frozen at the Majordomo commission.
 */
import { contractBillingPolicy } from '@repo/billing';
import { MajordomoRepo, type MajordomoRow, RatingRepo, UserRepo } from '@repo/db';
import { Cause, Data, Effect, Exit, Option } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authenticate,
  authErrorToResponse,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import {
  contractFeeRatesFor,
  fastTrackBlocker,
  isMajordomoEligible,
  loadMajordomoFacts,
  MAJORDOMO_CLEAN_RECORD_DAYS,
  MAJORDOMO_FAST_TRACK_HUGS,
  MAJORDOMO_INACTIVE_DAYS,
  MAJORDOMO_MIN_AGREEMENTS,
  MAJORDOMO_MIN_PERCENT_UP,
  MAJORDOMO_PAUSE_PERCENT_UP,
  MAJORDOMO_WELCOME_HUGS,
  majordomoChecks,
  majordomoRules,
  RATING_MIN_TO_SHOW,
  type MajordomoFacts,
  type MajordomoRules
} from '@/api/lib/majordomo';

export class MajordomoRepoError extends Data.TaggedError('MajordomoRepoError')<{
  cause: unknown;
}> {}
export class MajordomoHelperNotFoundError extends Data.TaggedError('MajordomoHelperNotFoundError')<{
  userId: string;
}> {}
export class MajordomoNotEligibleError extends Data.TaggedError('MajordomoNotEligibleError')<{
  missing: ReadonlyArray<string>;
}> {}
export class MajordomoAlreadyAppliedError extends Data.TaggedError(
  'MajordomoAlreadyAppliedError'
)<{}> {}
export class MajordomoFastTrackError extends Data.TaggedError('MajordomoFastTrackError')<{
  reason: 'insufficient' | 'already' | 'not_needed' | 'other_requirements';
}> {}
/** Revoking takes a title away: there is none on an application, a declined
 * one, or one already revoked. */
export class MajordomoNotRevocableError extends Data.TaggedError('MajordomoNotRevocableError')<{
  status: string;
}> {}

const mapRepoError = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.mapError((cause) => new MajordomoRepoError({ cause })));

const USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

const statusOf = (row: MajordomoRow | null) =>
  row
    ? {
        status: row.status,
        pausedReason: row.pausedReason,
        appliedAt: row.appliedAt?.toISOString() ?? null,
        approvedAt: row.approvedAt?.toISOString() ?? null
      }
    : null;

/** The numbers each requirement is measured against, for the helper's card
 * and the admin board: every figure the screens print comes from here. */
export const majordomoTargets = (rules: MajordomoRules) => ({
  paidHours: Math.ceil(rules.minPaidMinutes / 60),
  agreements: MAJORDOMO_MIN_AGREEMENTS,
  percentUp: MAJORDOMO_MIN_PERCENT_UP,
  minRatings: RATING_MIN_TO_SHOW,
  tenureDays: rules.minTenureDays,
  cleanRecordDays: MAJORDOMO_CLEAN_RECORD_DAYS,
  pausePercentUp: MAJORDOMO_PAUSE_PERCENT_UP,
  inactiveDays: MAJORDOMO_INACTIVE_DAYS,
  fastTrackHugs: MAJORDOMO_FAST_TRACK_HUGS,
  welcomeHugs: MAJORDOMO_WELCOME_HUGS
});

const progressOf = (facts: MajordomoFacts, now: Date, rules: MajordomoRules) => ({
  checks: majordomoChecks(facts, now, rules),
  eligible: isMajordomoEligible(facts, now, rules),
  paidHours: Math.floor(facts.paidMinutes / 60),
  agreements: facts.agreementsWithCare,
  ratings: { count: facts.ratings.count, percentUp: facts.ratings.percentUp },
  fastTracked: facts.fastTracked
});

const loadFacts = (userId: string, now: Date) =>
  loadMajordomoFacts(userId, now).pipe((errors) => mapRepoError(errors));

/** A helper's own Majordomo page: where they stand and what's left. */
export const myMajordomoProgram = (userId: string, now: Date) =>
  Effect.gen(function* () {
    const repo = yield* MajordomoRepo;
    const facts = yield* loadFacts(userId, now);
    if (facts === null) return yield* new MajordomoHelperNotFoundError({ userId });
    const row = yield* repo.find(userId).pipe((errors) => mapRepoError(errors));
    const policy = yield* contractBillingPolicy;
    const rules = yield* majordomoRules;
    // What a contract accepted today with this helper would be frozen at.
    const rates = yield* contractFeeRatesFor(userId).pipe((errors) => mapRepoError(errors));
    const progress = progressOf(facts, now, rules);
    const hugs = yield* repo.hugBalance(userId).pipe((errors) => mapRepoError(errors));
    return {
      majordomo: statusOf(row),
      progress,
      // The fast track button: the helper's hugs and what stands in its way
      // (null: it can be used now), the same rule fastTrackProgram enforces.
      fastTrack: {
        hugs,
        blockedBy:
          fastTrackBlocker(progress.checks) ??
          (hugs < MAJORDOMO_FAST_TRACK_HUGS ? ('insufficient' as const) : null)
      },
      targets: majordomoTargets(rules),
      commission: {
        standardPercent: policy.providerCommissionBps / 100,
        majordomoPercent: policy.majordomoCommissionBps / 100,
        respitePercent: rates.respiteProviderCommissionBps / 100
      }
    };
  });

/** Spend hugs to skip the tenure wait, once, and only when the wait is the
 * single requirement left: hugs never go on a title still out of reach. */
export const fastTrackProgram = (userId: string, now: Date) =>
  Effect.gen(function* () {
    const facts = yield* loadFacts(userId, now);
    if (facts === null) return yield* new MajordomoHelperNotFoundError({ userId });
    const rules = yield* majordomoRules;
    const blocker = fastTrackBlocker(majordomoChecks(facts, now, rules));
    if (blocker !== null) return yield* new MajordomoFastTrackError({ reason: blocker });
    const repo = yield* MajordomoRepo;
    const result = yield* repo
      .fastTrack(userId, MAJORDOMO_FAST_TRACK_HUGS)
      .pipe((errors) => mapRepoError(errors));
    if (!result.ok) return yield* new MajordomoFastTrackError({ reason: result.reason });
    return { balance: result.balance };
  });

/** A helper who meets every rule applies; an admin then approves or declines. */
export const applyMajordomoProgram = (userId: string, now: Date) =>
  Effect.gen(function* () {
    const facts = yield* loadFacts(userId, now);
    if (facts === null) return yield* new MajordomoHelperNotFoundError({ userId });
    const rules = yield* majordomoRules;
    const missing = majordomoChecks(facts, now, rules)
      .filter((check) => !check.met)
      .map((check) => check.key);
    if (missing.length > 0) return yield* new MajordomoNotEligibleError({ missing });
    const repo = yield* MajordomoRepo;
    const row = yield* repo.apply(userId).pipe((errors) => mapRepoError(errors));
    if (row === null) return yield* new MajordomoAlreadyAppliedError();
    return { majordomo: statusOf(row) };
  });

export const myMajordomoRouteProgram = (headers: Headers, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { majordomo: ['read'] })(authenticated);
    return yield* myMajordomoProgram(user.id, now);
  });

export const fastTrackRouteProgram = (headers: Headers, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { majordomo: ['fast-track'] })(
      authenticated
    );
    return yield* fastTrackProgram(user.id, now);
  });

export const applyMajordomoRouteProgram = (headers: Headers, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { majordomo: ['apply'] })(authenticated);
    return yield* applyMajordomoProgram(user.id, now);
  });

// --- admin ------------------------------------------------------------------

/** Who is ready to approve, and every Majordomo. */
export const adminMajordomoProgram = (now: Date) =>
  Effect.gen(function* () {
    const repo = yield* MajordomoRepo;
    const users = yield* UserRepo;
    const rules = yield* majordomoRules;
    const candidateIds = yield* repo
      .listCandidateIds(rules.minPaidMinutes)
      .pipe((errors) => mapRepoError(errors));
    const candidates = yield* Effect.forEach(
      candidateIds,
      (userId) =>
        Effect.gen(function* () {
          const facts = yield* loadFacts(userId, now);
          if (facts === null) return null;
          const user = yield* users.findById(userId).pipe(
            Effect.map((found) => ({ name: found.name, email: found.email })),
            Effect.catchTag('DBNotFoundError', () => Effect.succeed(null)),
            (errors) => mapRepoError(errors)
          );
          return user ? { userId, ...user, ...progressOf(facts, now, rules) } : null;
        }),
      { concurrency: 4 }
    );
    const majordomos = yield* repo.list().pipe((errors) => mapRepoError(errors));
    // Applications, each with where the helper stands today.
    const applications = yield* Effect.forEach(
      majordomos.filter((row) => row.status === 'applied'),
      (row) =>
        Effect.gen(function* () {
          const facts = yield* loadFacts(row.userId, now);
          if (facts === null) return null;
          return {
            userId: row.userId,
            name: row.name,
            email: row.email,
            appliedAt: row.appliedAt?.toISOString() ?? null,
            ...progressOf(facts, now, rules)
          };
        }),
      { concurrency: 4 }
    );
    return {
      applications: applications.filter((application) => application !== null),
      candidates: candidates.filter((candidate) => candidate !== null),
      majordomos: majordomos
        .filter((row) => row.status !== 'applied' && row.status !== 'declined')
        .map((row) => ({
          userId: row.userId,
          name: row.name,
          email: row.email,
          status: row.status,
          pausedReason: row.pausedReason,
          appliedAt: row.appliedAt?.toISOString() ?? null,
          approvedAt: row.approvedAt?.toISOString() ?? null
        })),
      targets: majordomoTargets(rules)
    };
  });

/** Approve a helper who meets every rule; pays the welcome hugs once. */
export const approveMajordomoProgram = (input: {
  adminUserId: string;
  userId: string;
  now: Date;
}) =>
  Effect.gen(function* () {
    if (!USER_ID.test(input.userId)) {
      return yield* new MajordomoHelperNotFoundError({ userId: input.userId });
    }
    const facts = yield* loadFacts(input.userId, input.now);
    if (facts === null) return yield* new MajordomoHelperNotFoundError({ userId: input.userId });
    const rules = yield* majordomoRules;
    const missing = majordomoChecks(facts, input.now, rules)
      .filter((check) => !check.met)
      .map((check) => check.key);
    if (missing.length > 0) return yield* new MajordomoNotEligibleError({ missing });
    const repo = yield* MajordomoRepo;
    const row = yield* repo
      .approve({
        userId: input.userId,
        adminUserId: input.adminUserId,
        welcomeHugs: MAJORDOMO_WELCOME_HUGS
      })
      .pipe((errors) => mapRepoError(errors));
    return { majordomo: statusOf(row) };
  });

/** Decline an application; the helper can apply again. */
export const declineMajordomoProgram = (userId: string) =>
  Effect.gen(function* () {
    if (!USER_ID.test(userId)) return yield* new MajordomoHelperNotFoundError({ userId });
    const repo = yield* MajordomoRepo;
    const current = yield* repo.find(userId).pipe((errors) => mapRepoError(errors));
    if (current?.status !== 'applied') return yield* new MajordomoHelperNotFoundError({ userId });
    const row = yield* repo
      .setStatus(userId, 'declined', null, ['applied'])
      .pipe((errors) => mapRepoError(errors));
    // Null: it stopped being an application between the two statements.
    if (row === null) return yield* new MajordomoHelperNotFoundError({ userId });
    return { majordomo: statusOf(row) };
  });

const REVOCABLE = ['active', 'paused'] as const;

/** Take the title away from a Majordomo (active or paused). An application
 * is declined instead, and a declined or revoked row has no title to take. */
export const revokeMajordomoProgram = (userId: string) =>
  Effect.gen(function* () {
    if (!USER_ID.test(userId)) return yield* new MajordomoHelperNotFoundError({ userId });
    const repo = yield* MajordomoRepo;
    const current = yield* repo.find(userId).pipe((errors) => mapRepoError(errors));
    if (current === null) return yield* new MajordomoHelperNotFoundError({ userId });
    if (!REVOCABLE.some((status) => status === current.status)) {
      return yield* new MajordomoNotRevocableError({ status: current.status });
    }
    const row = yield* repo
      .setStatus(userId, 'revoked', null, REVOCABLE)
      .pipe((errors) => mapRepoError(errors));
    // Null: the status changed between the two statements.
    if (row === null) return yield* new MajordomoNotRevocableError({ status: current.status });
    return { majordomo: statusOf(row) };
  });

const THUMBS_DOWN_LIMIT = 50;

/** A helper's thumbs down for the team reviewing them: the reason, the
 * family's note and whether it still counts. Admins only; the rated helper
 * never sees these (the family was told so). */
export const helperThumbsDownProgram = (userId: string) =>
  Effect.gen(function* () {
    if (!USER_ID.test(userId)) return yield* new MajordomoHelperNotFoundError({ userId });
    const ratings = yield* RatingRepo;
    const rows = yield* ratings
      .listDownForHelper(userId, THUMBS_DOWN_LIMIT)
      .pipe((errors) => mapRepoError(errors));
    return {
      thumbsDown: rows.map((row) => ({
        ratingId: row.ratingId,
        reason: row.reason,
        note: row.note,
        ratedAt: row.ratedAt.toISOString(),
        sessionStartsAt: row.sessionStartsAt.toISOString(),
        familyName: row.familyName,
        counted: row.counted
      }))
    };
  });

export const adminMajordomoRouteProgram = (headers: Headers, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { majordomo: ['manage'] })(authenticated);
    return yield* adminMajordomoProgram(now);
  });

export const approveMajordomoRouteProgram = (headers: Headers, userId: string, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { majordomo: ['manage'] })(authenticated);
    return yield* approveMajordomoProgram({ adminUserId: user.id, userId, now });
  });

export const declineMajordomoRouteProgram = (headers: Headers, userId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { majordomo: ['manage'] })(authenticated);
    return yield* declineMajordomoProgram(userId);
  });

export const revokeMajordomoRouteProgram = (headers: Headers, userId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { majordomo: ['manage'] })(authenticated);
    return yield* revokeMajordomoProgram(userId);
  });

export const helperThumbsDownRouteProgram = (headers: Headers, userId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { majordomo: ['manage'] })(authenticated);
    return yield* helperThumbsDownProgram(userId);
  });

// --- responses ----------------------------------------------------------------

type MajordomoError =
  | Effect.Effect.Error<ReturnType<typeof myMajordomoRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof fastTrackRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof adminMajordomoRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof approveMajordomoRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof revokeMajordomoRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof applyMajordomoRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof declineMajordomoRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof helperThumbsDownRouteProgram>>;

const errorBody = <C extends string>(code: C, message: string) => ({ error: { code, message } });

const errorToResponse = (c: HonoContext<HonoEnv>, error: MajordomoError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'MajordomoRepoError':
      return c.json(errorBody('MAJORDOMO_UNAVAILABLE', 'Majordomo is unavailable right now.'), 500);
    case 'MajordomoHelperNotFoundError':
      return c.json(errorBody('MAJORDOMO_HELPER_NOT_FOUND', 'No helper has that id.'), 404);
    case 'MajordomoNotEligibleError':
      return c.json(
        {
          error: {
            code: 'MAJORDOMO_NOT_ELIGIBLE' as const,
            message: 'This helper doesn’t meet every Majordomo rule yet.',
            missing: error.missing
          }
        },
        409
      );
    case 'MajordomoAlreadyAppliedError':
      return c.json(
        errorBody(
          'MAJORDOMO_ALREADY_APPLIED',
          'Your application is already in, or you’re already a Majordomo.'
        ),
        409
      );
    case 'MajordomoNotRevocableError':
      return c.json(
        errorBody('MAJORDOMO_NOT_REVOCABLE', 'Only an active or paused Majordomo can be revoked.'),
        409
      );
    case 'MajordomoFastTrackError':
      return c.json(
        errorBody(
          error.reason === 'insufficient'
            ? ('MAJORDOMO_FAST_TRACK_INSUFFICIENT' as const)
            : error.reason === 'already'
              ? ('MAJORDOMO_FAST_TRACK_ALREADY' as const)
              : error.reason === 'other_requirements'
                ? ('MAJORDOMO_FAST_TRACK_TOO_EARLY' as const)
                : ('MAJORDOMO_FAST_TRACK_NOT_NEEDED' as const),
          error.reason === 'insufficient'
            ? `You need ${MAJORDOMO_FAST_TRACK_HUGS} hugs.`
            : error.reason === 'already'
              ? 'You already skipped the wait.'
              : error.reason === 'other_requirements'
                ? 'You can skip the wait once it’s the only requirement left.'
                : 'You’ve already been on Poppynz long enough.'
        ),
        409
      );
    default:
      return handleNever(c, error);
  }
};

const failureResponse = (c: HonoContext<HonoEnv>, cause: Cause.Cause<MajordomoError>) => {
  const failure = Cause.failureOption(cause);
  return Option.isSome(failure)
    ? errorToResponse(c, failure.value)
    : c.json(errorBody('INTERNAL_SERVER_ERROR', 'Unexpected server error.'), 500);
};

export async function myMajordomoHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(myMajordomoRouteProgram(c.req.raw.headers, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function fastTrackHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(fastTrackRouteProgram(c.req.raw.headers, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data, 201),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function adminMajordomoHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(adminMajordomoRouteProgram(c.req.raw.headers, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function approveMajordomoHandler(c: HonoContext<HonoEnv>, userId: string) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(approveMajordomoRouteProgram(c.req.raw.headers, userId, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data, 201),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function revokeMajordomoHandler(c: HonoContext<HonoEnv>, userId: string) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(revokeMajordomoRouteProgram(c.req.raw.headers, userId));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function helperThumbsDownHandler(c: HonoContext<HonoEnv>, userId: string) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(helperThumbsDownRouteProgram(c.req.raw.headers, userId));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function applyMajordomoHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(applyMajordomoRouteProgram(c.req.raw.headers, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data, 201),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function declineMajordomoHandler(c: HonoContext<HonoEnv>, userId: string) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(declineMajordomoRouteProgram(c.req.raw.headers, userId));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

/**
 * Poppynz Points. Members read their balance, history and rewards, and spend
 * points on a reward; admins fulfil or cancel reward requests and adjust
 * balances by hand. The earning rules live in @repo/points and are applied
 * by the worker's daily sweep, never by these routes.
 */
import type { SqlError } from '@effect/sql/SqlError';
import {
  PointsRepo,
  UserRepo,
  type PointsLedgerEntry,
  type PointsRedemptionRow,
  type PointsRedemptionWithUser
} from '@repo/db';
import {
  MAX_ADJUSTMENT_POINTS,
  POINTS_PER_PAID_HOUR,
  REFERRAL_BONUS_POINTS,
  REFERRAL_QUALIFYING_MINUTES,
  WAITLIST_SIGNUP_POINTS,
  REFERRAL_SIGNUP_POINTS,
  REFERRAL_SIGNUP_LIMIT,
  PROFILE_APPROVED_POINTS,
  PROFILE_FAST_POINTS,
  PROFILE_FAST_DAYS,
  findReward,
  rewardsFor,
  type PointsRole
} from '@repo/points';
import { programRules } from '@repo/env';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import {
  parseJsonBody,
  requestValidationErrorToResponse,
  validateInput
} from '@/api/lib/schema-validator';

export class PointsRepoError extends Data.TaggedError('PointsRepoError')<{ cause: SqlError }> {}
export class PointsRewardUnavailableError extends Data.TaggedError(
  'PointsRewardUnavailableError'
)<{}> {}
export class PointsInsufficientError extends Data.TaggedError('PointsInsufficientError')<{
  balance: number;
  needed: number;
}> {}
export class PointsRedemptionNotFoundError extends Data.TaggedError(
  'PointsRedemptionNotFoundError'
)<{}> {}
export class PointsRedemptionAlreadyHandledError extends Data.TaggedError(
  'PointsRedemptionAlreadyHandledError'
)<{}> {}
export class PointsUserNotFoundError extends Data.TaggedError('PointsUserNotFoundError')<{}> {}
export class PointsWouldGoNegativeError extends Data.TaggedError('PointsWouldGoNegativeError')<{
  balance: number;
}> {}

const mapRepoError = <A, R>(effect: Effect.Effect<A, SqlError, R>) =>
  effect.pipe(Effect.mapError((cause) => new PointsRepoError({ cause })));

/** The newest entries shown; `entriesTruncated` says when there are more. */
const HISTORY_LIMIT = 100;

const pointsRoleOf = (role: string | null | undefined): PointsRole | null =>
  role === 'family' || role === 'service-provider' ? role : null;

const toEntry = (entry: PointsLedgerEntry) => ({
  id: entry.id,
  points: entry.points,
  kind: entry.kind,
  note: entry.note,
  createdAt: entry.createdAt.toISOString()
});

const toRedemption = (redemption: PointsRedemptionRow) => ({
  id: redemption.id,
  rewardKey: redemption.rewardKey,
  points: redemption.points,
  status: redemption.status,
  note: redemption.note,
  createdAt: redemption.createdAt.toISOString(),
  handledAt: redemption.handledAt?.toISOString() ?? null
});

const toAdminRedemption = (redemption: PointsRedemptionWithUser) => ({
  ...toRedemption(redemption),
  user: { id: redemption.userId, ...redemption.user },
  balance: redemption.balance
});

/* ---------- member: summary ---------- */

export const summaryProgram = (userId: string, role: string | null | undefined) =>
  Effect.gen(function* () {
    const repo = yield* PointsRepo;
    const [balance, entries, redemptions] = yield* Effect.all(
      // One more than is shown, to know whether the history was cut.
      [
        repo.balance(userId),
        repo.listEntries(userId, HISTORY_LIMIT + 1),
        repo.listRedemptions(userId)
      ],
      { concurrency: 'unbounded' }
    ).pipe((errors) => mapRepoError(errors));
    const pointsRole = pointsRoleOf(role);
    const { pointsSettleDays: settleDays } = yield* programRules;
    return {
      balance,
      entries: entries.slice(0, HISTORY_LIMIT).map(toEntry),
      entriesTruncated: entries.length > HISTORY_LIMIT,
      redemptions: redemptions.map(toRedemption),
      rewards: (pointsRole ? rewardsFor(pointsRole) : []).map((reward) => ({
        key: reward.key,
        points: reward.points
      })),
      rules: {
        pointsPerPaidHour: POINTS_PER_PAID_HOUR,
        settleDays,
        referralBonusPoints: REFERRAL_BONUS_POINTS,
        referralQualifyingHours: REFERRAL_QUALIFYING_MINUTES / 60,
        waitlistSignupPoints: WAITLIST_SIGNUP_POINTS,
        referralSignupPoints: REFERRAL_SIGNUP_POINTS,
        referralSignupLimit: REFERRAL_SIGNUP_LIMIT,
        profileApprovedPoints: PROFILE_APPROVED_POINTS,
        profileFastPoints: PROFILE_FAST_POINTS,
        profileFastDays: PROFILE_FAST_DAYS
      }
    };
  });

export const summaryRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { points: ['read'] })(authenticated);
    return yield* summaryProgram(user.id, user.role);
  });

/* ---------- member: redeem ---------- */

export const redeemValidationError = {
  code: 'INVALID_POINTS_REDEMPTION',
  message: 'Choose a reward.'
} as const;

export const redeemSchema = Schema.Struct({ reward: Schema.String.pipe(Schema.maxLength(60)) });

export const redeemProgram = (userId: string, role: string | null | undefined, body: unknown) =>
  Effect.gen(function* () {
    const input = yield* validateInput(redeemSchema, redeemValidationError)(body);
    const pointsRole = pointsRoleOf(role);
    const reward = pointsRole ? findReward(input.reward, pointsRole) : null;
    if (!reward) return yield* Effect.fail(new PointsRewardUnavailableError());
    const repo = yield* PointsRepo;
    const result = yield* repo
      .redeem({ userId, rewardKey: reward.key, points: reward.points })
      .pipe((errors) => mapRepoError(errors));
    if (!result.ok) {
      return yield* Effect.fail(
        new PointsInsufficientError({ balance: result.balance, needed: reward.points })
      );
    }
    return { redemption: toRedemption(result.redemption), balance: result.balance };
  });

export const redeemRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const body = yield* parseJsonBody(c, redeemValidationError);
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { points: ['redeem'] })(authenticated);
    return yield* redeemProgram(user.id, user.role, body);
  });

/* ---------- admin: redemption requests ---------- */

const REDEMPTION_STATUSES = ['requested', 'fulfilled', 'cancelled'] as const;

export const adminListProgram = (status: string | undefined) =>
  Effect.gen(function* () {
    const wanted = REDEMPTION_STATUSES.find((value) => value === status) ?? 'requested';
    const repo = yield* PointsRepo;
    const redemptions = yield* repo
      .listRedemptionsByStatus(wanted)
      .pipe((errors) => mapRepoError(errors));
    return { status: wanted, redemptions: redemptions.map(toAdminRedemption) };
  });

/* ---------- admin: one member's club (the Users page's details) ---------- */

const USER_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** A member's balance, history and reward requests, as they see them. */
export const adminMemberProgram = (userId: string) =>
  Effect.gen(function* () {
    if (!USER_ID.test(userId)) return yield* new PointsUserNotFoundError();
    const users = yield* UserRepo;
    const member = yield* users.findById(userId).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.fail(new PointsUserNotFoundError()),
        SqlError: (cause) => Effect.fail(new PointsRepoError({ cause }))
      })
    );
    return yield* summaryProgram(member.id, member.role);
  });

export const adminMemberRouteProgram = (headers: Headers, userId: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { points: ['manage'] })(authenticated);
    return yield* adminMemberProgram(userId);
  });

export const adminListRouteProgram = (headers: Headers, status: string | undefined) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { points: ['manage'] })(authenticated);
    return yield* adminListProgram(status);
  });

export const resolveValidationError = {
  code: 'INVALID_POINTS_RESOLUTION',
  message: 'Choose fulfil or cancel.'
} as const;

const optionalNote = Schema.optional(
  Schema.NullOr(Schema.Trim.pipe(Schema.maxLength(500)))
);

export const resolveSchema = Schema.Struct({
  action: Schema.Literal('fulfil', 'cancel'),
  note: optionalNote
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const resolveProgram = (adminUserId: string, id: string, body: unknown) =>
  Effect.gen(function* () {
    const input = yield* validateInput(resolveSchema, resolveValidationError)(body);
    if (!UUID.test(id)) return yield* Effect.fail(new PointsRedemptionNotFoundError());
    const repo = yield* PointsRepo;
    const result = yield* repo
      .resolveRedemption({ id, action: input.action, adminUserId, note: input.note || null })
      .pipe((errors) => mapRepoError(errors));
    if (!result.ok) {
      return yield* Effect.fail(
        result.reason === 'not_found'
          ? new PointsRedemptionNotFoundError()
          : new PointsRedemptionAlreadyHandledError()
      );
    }
    return { redemption: toRedemption(result.redemption) };
  });

export const resolveRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers, id: string) =>
  Effect.gen(function* () {
    const body = yield* parseJsonBody(c, resolveValidationError);
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { points: ['manage'] })(authenticated);
    return yield* resolveProgram(user.id, id, body);
  });

/* ---------- admin: adjustments ---------- */

export const adjustValidationError = {
  code: 'INVALID_POINTS_ADJUSTMENT',
  message: `Enter an email, a whole number of points (not 0, at most ${MAX_ADJUSTMENT_POINTS} either way) and a reason.`
} as const;

export const adjustSchema = Schema.Struct({
  email: Schema.Trim.pipe(Schema.minLength(3), Schema.maxLength(254)),
  points: Schema.Int.pipe(
    Schema.between(-MAX_ADJUSTMENT_POINTS, MAX_ADJUSTMENT_POINTS),
    Schema.filter((value) => value !== 0 || 'Points cannot be 0.')
  ),
  note: Schema.Trim.pipe(Schema.minLength(3), Schema.maxLength(500))
});

export const adjustProgram = (adminUserId: string, body: unknown) =>
  Effect.gen(function* () {
    const input = yield* validateInput(adjustSchema, adjustValidationError)(body);
    const userRepo = yield* UserRepo;
    const target = yield* userRepo.findByEmail(input.email.toLowerCase()).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.fail(new PointsUserNotFoundError()),
        SqlError: (cause) => Effect.fail(new PointsRepoError({ cause }))
      })
    );
    const repo = yield* PointsRepo;
    const result = yield* repo
      .adjust({ userId: target.id, points: input.points, note: input.note, adminUserId })
      .pipe((errors) => mapRepoError(errors));
    if (!result.ok) {
      return yield* Effect.fail(
        result.reason === 'user_not_found'
          ? new PointsUserNotFoundError()
          : new PointsWouldGoNegativeError({ balance: result.balance })
      );
    }
    return { userId: target.id, balance: result.balance };
  });

export const adjustRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const body = yield* parseJsonBody(c, adjustValidationError);
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { points: ['manage'] })(authenticated);
    return yield* adjustProgram(user.id, body);
  });

/* ---------- responses ---------- */

type PointsRouteError =
  | Effect.Effect.Error<ReturnType<typeof summaryRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof redeemRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof adminListRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof adminMemberRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof resolveRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof adjustRouteProgram>>;

const pointsErrorToResponse = (c: HonoContext<HonoEnv>, error: PointsRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'PointsRepoError':
      return c.json(
        {
          error: {
            code: 'POINTS_UNAVAILABLE' as const,
            message: 'Points are unavailable right now. Please try again.'
          }
        },
        500
      );
    case 'PointsRewardUnavailableError':
      return c.json(
        {
          error: {
            code: 'POINTS_REWARD_UNAVAILABLE' as const,
            message: 'That reward is not available to you.'
          }
        },
        400
      );
    case 'PointsInsufficientError':
      return c.json(
        {
          error: {
            code: 'POINTS_INSUFFICIENT' as const,
            message: 'You do not have enough points for that reward yet.',
            balance: error.balance,
            needed: error.needed
          }
        },
        409
      );
    case 'PointsRedemptionNotFoundError':
      return c.json(
        { error: { code: 'POINTS_REDEMPTION_NOT_FOUND' as const, message: 'Request not found.' } },
        404
      );
    case 'PointsRedemptionAlreadyHandledError':
      return c.json(
        {
          error: {
            code: 'POINTS_REDEMPTION_ALREADY_HANDLED' as const,
            message: 'This request was already handled.'
          }
        },
        409
      );
    case 'PointsUserNotFoundError':
      return c.json(
        { error: { code: 'POINTS_USER_NOT_FOUND' as const, message: 'No account found.' } },
        404
      );
    case 'PointsWouldGoNegativeError':
      return c.json(
        {
          error: {
            code: 'POINTS_WOULD_GO_NEGATIVE' as const,
            message: 'That would take the balance below 0.',
            balance: error.balance
          }
        },
        409
      );
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <A>(
  c: HonoContext<HonoEnv>,
  exit: Exit.Exit<A, PointsRouteError>,
  status: 200 | 201 = 200
) =>
  Exit.match(exit, {
    onSuccess: (data) => c.json(data, status),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      return Option.isSome(failure)
        ? pointsErrorToResponse(c, failure.value)
        : c.json(
            { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
            500
          );
    }
  });

export async function summaryHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(summaryRouteProgram(c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function redeemHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(redeemRouteProgram(c, c.req.raw.headers));
  return exitToResponse(c, exit, 201);
}

export async function adminListHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(adminListRouteProgram(c.req.raw.headers, c.req.query('status')));
  return exitToResponse(c, exit);
}

export async function adminMemberHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(adminMemberRouteProgram(c.req.raw.headers, c.req.param('userId') ?? ''));
  return exitToResponse(c, exit);
}

export async function resolveHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(resolveRouteProgram(c, c.req.raw.headers, c.req.param('id') ?? ''));
  return exitToResponse(c, exit);
}

export async function adjustHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(adjustRouteProgram(c, c.req.raw.headers));
  return exitToResponse(c, exit);
}

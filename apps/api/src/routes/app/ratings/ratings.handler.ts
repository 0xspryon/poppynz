/**
 * Session ratings (Kay, 2026-12-11), like Uber Eats: after a completed
 * session the family gives a thumbs up (with optional compliments, shown on
 * the helper's profile) or a thumbs down (with a reason only the Poppynz team
 * sees). One rating per session; rating again replaces it.
 */
import { RatingRepo } from '@repo/db';
import { programRules } from '@repo/env';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authenticate,
  authErrorToResponse,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import { RATING_COMPLIMENTS, RATING_REASONS } from '@/api/lib/majordomo';

export class RatingRepoError extends Data.TaggedError('RatingRepoError')<{ cause: unknown }> {}
export class InvalidRatingError extends Data.TaggedError('InvalidRatingError')<{
  message: string;
}> {}
export class RatingSessionNotFoundError extends Data.TaggedError('RatingSessionNotFoundError')<{
  sessionId: string;
}> {}
export class RatingClosedError extends Data.TaggedError('RatingClosedError')<{
  openDays: number;
}> {}

const mapRepoError = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.mapError((cause) => new RatingRepoError({ cause })));

const DAY_MS = 24 * 60 * 60 * 1000;
// The exact shape: anything looser (36 dashes, say) reaches the database,
// which refuses it as a uuid and turns a bad request into a 500.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RatingBody = Schema.Struct({
  sessionId: Schema.String.pipe(Schema.pattern(UUID)),
  thumbs: Schema.Literal('up', 'down'),
  compliments: Schema.optional(Schema.Array(Schema.Literal(...RATING_COMPLIMENTS))),
  reason: Schema.optional(Schema.NullOr(Schema.Literal(...RATING_REASONS))),
  note: Schema.optional(Schema.NullOr(Schema.String.pipe(Schema.maxLength(1000))))
});

/** The family's completed, unrated sessions still open for rating (the last
 * RATING_OPEN_DAYS days, 30 unless the environment says otherwise). A visit
 * cancelled or in dispute isn't offered: its rating wouldn't count. */
export const listPendingRatingsProgram = (familyUserId: string, now: Date) =>
  Effect.gen(function* () {
    const repo = yield* RatingRepo;
    const { ratingOpenDays } = yield* programRules;
    const pending = yield* repo
      .listPendingForFamily(familyUserId, new Date(now.getTime() - ratingOpenDays * DAY_MS))
      .pipe((errors) => mapRepoError(errors));
    return {
      // For the "visits can be rated for N days" wording on the screen.
      openDays: ratingOpenDays,
      pending: pending.map((session) => ({
        sessionId: session.sessionId,
        contractId: session.contractId,
        startsAt: session.startsAt.toISOString(),
        endsAt: session.endsAt.toISOString(),
        helperName: session.helperFirstName ?? session.helperName
      }))
    };
  });

export const rateSessionProgram = (input: { familyUserId: string; body: unknown; now: Date }) =>
  Effect.gen(function* () {
    const body = yield* Schema.decodeUnknown(RatingBody)(input.body).pipe(
      Effect.mapError(
        () =>
          new InvalidRatingError({
            message: 'Choose thumbs up or down; compliments and reasons must be from the list.'
          })
      )
    );
    const reason = body.thumbs === 'down' ? (body.reason ?? null) : null;
    if (body.thumbs === 'down' && reason === null) {
      return yield* new InvalidRatingError({ message: 'Tell us what went wrong.' });
    }
    const compliments = body.thumbs === 'up' ? [...new Set(body.compliments ?? [])] : [];
    const repo = yield* RatingRepo;
    const session = yield* repo
      .findRateableSession(body.sessionId, input.familyUserId)
      .pipe((errors) => mapRepoError(errors));
    if (session === null) return yield* new RatingSessionNotFoundError({ sessionId: body.sessionId });
    const { ratingOpenDays } = yield* programRules;
    if (input.now.getTime() - session.endsAt.getTime() > ratingOpenDays * DAY_MS) {
      return yield* new RatingClosedError({ openDays: ratingOpenDays });
    }
    const row = yield* repo
      .upsert({
        sessionId: session.sessionId,
        raterUserId: input.familyUserId,
        helperUserId: session.helperUserId,
        thumbs: body.thumbs,
        compliments,
        reason,
        note: body.note?.trim() || null
      })
      .pipe((errors) => mapRepoError(errors));
    return {
      rating: {
        sessionId: row.sessionId,
        thumbs: row.thumbs as 'up' | 'down',
        compliments: row.compliments,
        reason: row.reason
      }
    };
  });

export const listPendingRatingsRouteProgram = (headers: Headers, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { rating: ['create'] })(authenticated);
    return yield* listPendingRatingsProgram(user.id, now);
  });

export const rateSessionRouteProgram = (headers: Headers, body: unknown, now: Date) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { rating: ['create'] })(authenticated);
    return yield* rateSessionProgram({ familyUserId: user.id, body, now });
  });

type RatingsError =
  | Effect.Effect.Error<ReturnType<typeof listPendingRatingsRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof rateSessionRouteProgram>>;

const errorBody = <C extends string>(code: C, message: string) => ({ error: { code, message } });

const errorToResponse = (c: HonoContext<HonoEnv>, error: RatingsError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RatingRepoError':
      return c.json(errorBody('RATING_UNAVAILABLE', 'Ratings are unavailable right now.'), 500);
    case 'InvalidRatingError':
      return c.json(errorBody('INVALID_RATING', error.message), 400);
    case 'RatingSessionNotFoundError':
      return c.json(
        errorBody(
          'RATING_SESSION_NOT_FOUND',
          'That visit isn’t one of yours, isn’t finished yet, or was cancelled or is in dispute.'
        ),
        404
      );
    case 'RatingClosedError':
      return c.json(
        errorBody('RATING_CLOSED', `Visits can be rated for ${error.openDays} days.`),
        409
      );
    default:
      return handleNever(c, error);
  }
};

const failureResponse = (c: HonoContext<HonoEnv>, cause: Cause.Cause<RatingsError>) => {
  const failure = Cause.failureOption(cause);
  return Option.isSome(failure)
    ? errorToResponse(c, failure.value)
    : c.json(errorBody('INTERNAL_SERVER_ERROR', 'Unexpected server error.'), 500);
};

export async function listPendingRatingsHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(listPendingRatingsRouteProgram(c.req.raw.headers, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function rateSessionHandler(c: HonoContext<HonoEnv>) {
  const body = await c.req.json().catch(() => null);
  const exit = await c
    .get('runtime')
    .runPromiseExit(rateSessionRouteProgram(c.req.raw.headers, body, new Date()));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

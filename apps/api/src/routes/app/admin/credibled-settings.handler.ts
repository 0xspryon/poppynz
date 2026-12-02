import type { SqlError } from '@effect/sql/SqlError';
import { PlatformSettingsRepo, platformSettingKeys } from '@repo/db';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import { currentCredibledAdminFee } from '@/api/lib/credibled-admin-fee';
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

/**
 * The Credibled settings admins change on the fly (UAT): today the
 * administration fee added to every background-check order. Governed by
 * `kycDocumentType` — the same permission that prices each Credibled check.
 * A change applies to the next quote; a payment already started keeps the
 * fee frozen on its row.
 */

/** $1,000 — far above any sane fee; a typo guard, not a business rule. */
export const MAX_ADMIN_FEE_CENTS = 100_000;

class CredibledSettingsRepoError extends Data.TaggedError('CredibledSettingsRepoError')<{
  cause: SqlError;
}> {}

const invalidInput = {
  code: 'INVALID_CREDIBLED_SETTINGS_INPUT' as const,
  message: 'Invalid Credibled settings.'
};

const UpdateCredibledSettingsInput = Schema.Struct({
  adminFeeCents: Schema.Int.pipe(Schema.between(0, MAX_ADMIN_FEE_CENTS))
});

const mapRepoError = <A, R>(effect: Effect.Effect<A, SqlError, R>) =>
  effect.pipe(
    Effect.catchTag('SqlError', (cause) => Effect.fail(new CredibledSettingsRepoError({ cause })))
  );

const toResponse = (fee: Effect.Effect.Success<typeof currentCredibledAdminFee>) => ({
  adminFeeCents: fee.adminFeeCents,
  defaultAdminFeeCents: fee.defaultCents,
  source: fee.source,
  updatedAt: fee.updatedAt?.toISOString() ?? null
});

export const getCredibledSettingsRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { kycDocumentType: ['read'] })(authenticated);
    const fee = yield* currentCredibledAdminFee.pipe((errors) => mapRepoError(errors));
    return toResponse(fee);
  });

export const updateCredibledSettingsProgram = (actorUserId: string, adminFeeCents: number) =>
  Effect.gen(function* () {
    const settings = yield* PlatformSettingsRepo;
    yield* settings
      .set({ key: platformSettingKeys.credibledAdminFeeCents, value: adminFeeCents, actorUserId })
      .pipe((errors) => mapRepoError(errors));
    const fee = yield* currentCredibledAdminFee.pipe((errors) => mapRepoError(errors));
    return toResponse(fee);
  });

/** `body` is the request's JSON (`parseJsonBody`); a test passes its own. */
export const updateCredibledSettingsRouteProgram = <E>(
  headers: Headers,
  body: Effect.Effect<unknown, E>
) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const actor = yield* requirePermissions(headers, { kycDocumentType: ['write'] })(authenticated);
    const input = yield* validateInput(UpdateCredibledSettingsInput, invalidInput)(yield* body);
    return yield* updateCredibledSettingsProgram(actor.user.id, input.adminFeeCents);
  });

const updateProgramFor = (c: HonoContext<HonoEnv>) =>
  updateCredibledSettingsRouteProgram(c.req.raw.headers, parseJsonBody(c, invalidInput));

export type CredibledSettingsRouteError =
  | Effect.Effect.Error<ReturnType<typeof getCredibledSettingsRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof updateProgramFor>>;

const errorToResponse = (c: HonoContext<HonoEnv>, error: CredibledSettingsRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'CredibledSettingsRepoError':
      return c.json(
        {
          error: {
            code: 'CREDIBLED_SETTINGS_UNAVAILABLE' as const,
            message: 'Unable to read or save the Credibled settings.'
          }
        },
        500
      );
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <T>(
  c: HonoContext<HonoEnv>,
  exit: Exit.Exit<T, CredibledSettingsRouteError>
) =>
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

export async function getCredibledSettingsHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(getCredibledSettingsRouteProgram(c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function updateCredibledSettingsHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(updateProgramFor(c));
  return exitToResponse(c, exit);
}

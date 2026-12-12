/**
 * What makes a respite visit go well (Kay, 2026-12-11): the family writes it,
 * the helper on the same contract reads it, and nobody else does — not other
 * members, not the admin screens, not receipts, emails or the agreement.
 */
import { RespiteRepo, type CareNotes } from '@repo/db';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authenticate,
  authErrorToResponse,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import {
  parseJsonBody,
  requestValidationErrorToResponse,
  validateInput
} from '@/api/lib/schema-validator';
import { loadParticipantContract } from './contracts.handler';

export class CareNotesRepoError extends Data.TaggedError('CareNotesRepoError')<{
  cause: unknown;
}> {}
export class CareNotesFamilyOnlyError extends Data.TaggedError('CareNotesFamilyOnlyError')<{}> {}

const invalid = {
  code: 'INVALID_CARE_NOTES',
  message: 'Each answer can be up to 1000 characters.'
} as const;
const answer = Schema.Trim.pipe(Schema.maxLength(1000));
const validateNotes = validateInput(
  Schema.Struct({ communication: answer, transitions: answer, settling: answer, other: answer }),
  invalid
);
const validateId = validateInput(Schema.UUID, invalid);

const toResponse = (notes: CareNotes | null) => ({
  communication: notes?.communication ?? '',
  transitions: notes?.transitions ?? '',
  settling: notes?.settling ?? '',
  other: notes?.other ?? '',
  updatedAt: notes?.updatedAt.toISOString() ?? null
});

export const getCareNotesProgram = (viewerUserId: string, contractId: string) =>
  Effect.gen(function* () {
    const contract = yield* loadParticipantContract(contractId, viewerUserId);
    const notes = yield* (yield* RespiteRepo)
      .findNotes(contract.id)
      .pipe(Effect.mapError((cause) => new CareNotesRepoError({ cause })));
    return { notes: toResponse(notes), canEdit: contract.familyUserId === viewerUserId };
  });

export const saveCareNotesProgram = (
  viewerUserId: string,
  contractId: string,
  input: { communication: string; transitions: string; settling: string; other: string }
) =>
  Effect.gen(function* () {
    const contract = yield* loadParticipantContract(contractId, viewerUserId);
    if (contract.familyUserId !== viewerUserId) return yield* new CareNotesFamilyOnlyError();
    const notes = yield* (yield* RespiteRepo)
      .saveNotes(contract.id, input)
      .pipe(Effect.mapError((cause) => new CareNotesRepoError({ cause })));
    return { notes: toResponse(notes), canEdit: true };
  });

export const getCareNotesRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const id = yield* validateId(c.req.param('id'));
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { contract: ['read'] })(authenticated);
    return yield* getCareNotesProgram(user.id, id);
  });

export const saveCareNotesRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const id = yield* validateId(c.req.param('id'));
    const input = yield* validateNotes(yield* parseJsonBody(c, invalid));
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { contract: ['write'] })(authenticated);
    return yield* saveCareNotesProgram(user.id, id, input);
  });

type CareNotesError =
  | Effect.Effect.Error<ReturnType<typeof getCareNotesRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof saveCareNotesRouteProgram>>;

const errorBody = <C extends string>(code: C, message: string) => ({ error: { code, message } });

const errorToResponse = (c: HonoContext<HonoEnv>, error: CareNotesError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'ContractNotFoundError':
      return c.json(errorBody('CONTRACT_NOT_FOUND', 'Contract not found.'), 404);
    case 'CareNotesFamilyOnlyError':
      return c.json(errorBody('CARE_NOTES_FAMILY_ONLY', 'Only the family writes these notes.'), 403);
    case 'ContractRepoError':
    case 'CareNotesRepoError':
      return c.json(errorBody('CARE_NOTES_UNAVAILABLE', 'Visit notes are unavailable right now.'), 500);
    default:
      return handleNever(c, error);
  }
};

const failureResponse = (c: HonoContext<HonoEnv>, cause: Cause.Cause<CareNotesError>) => {
  const failure = Cause.failureOption(cause);
  return Option.isSome(failure)
    ? errorToResponse(c, failure.value)
    : c.json(errorBody('INTERNAL_SERVER_ERROR', 'Unexpected server error.'), 500);
};

export async function getCareNotesHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(getCareNotesRouteProgram(c, c.req.raw.headers));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function saveCareNotesHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(saveCareNotesRouteProgram(c, c.req.raw.headers));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

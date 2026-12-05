import type { SqlError } from '@effect/sql/SqlError';
import {
  CheckOrderRepo,
  DBNotFoundError,
  KycDocumentRepo,
  type KycDocumentType,
  type KycDocument,
  KycDocumentTypeRepo,
  UserRepo
} from '@repo/db';
import { objectBucketsConfig } from '@repo/env';
import { ObjectStorage, type ObjectStorageError } from '@repo/objs';
import type { ConfigError } from 'effect/ConfigError';
import { Cause, Data, Effect, Exit, Option } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  isAuthError,
  requirePermissions
} from '@/api/lib/effect-auth';
import { documentValidityMonths, resolveDocumentValidity } from '@/api/lib/kyc-document-validity';
import { scheduleProviderSearchReconcile } from '@/api/lib/provider-search-jobs';
import { toDateOnly } from '@/api/lib/safety-verification';
import { createUploadPresignForOwnerProgram } from '../uploads/upload.handler';
import {
  isRequestValidationError,
  parseJsonBody,
  requestValidationErrorToResponse
} from '@/api/lib/schema-validator';
import {
  kycDocJsonError,
  kycDocTypeJsonError,
  validateAdminKycAttachInput,
  validateAdminKycUploadUrlInput,
  validateKycDocumentExpiryUpdateInput,
  validateKycDocumentReviewInput,
  validateKycDocumentSubmitInput,
  validateKycDocumentTypeCreateInput,
  validateKycDocumentTypeUpdateInput
} from './kyc-docs.validator';

class KycValidationError extends Data.TaggedError('KycValidationError')<{ message: string }> {}
class KycNotFoundError extends Data.TaggedError('KycNotFoundError')<{
  entity: 'document' | 'documentType' | 'user';
}> {}
class KycUploadUrlError extends Data.TaggedError('KycUploadUrlError')<{
  cause: ObjectStorageError | ConfigError;
}> {}
class KycRepoError extends Data.TaggedError('KycRepoError')<{ cause: SqlError }> {}
class KycDocumentTypeConflictError extends Data.TaggedError('KycDocumentTypeConflictError')<{
  message: string;
}> {}
class KycFileMissingError extends Data.TaggedError('KycFileMissingError')<{}> {}
class KycFileUrlError extends Data.TaggedError('KycFileUrlError')<{
  cause: ObjectStorageError | ConfigError;
}> {}

const fileViewUrlTtlSeconds = 5 * 60;

/** Date-only YYYY-MM-DD; an issue date can't be in the future. Compared as
 * strings so no time zone can shift it (UAT #28). */
const parseIssuedOn = (value: string | null | undefined) => {
  if (!value) return Effect.succeed(null);
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return Effect.fail(new KycValidationError({ message: 'Issue date must be a valid date.' }));
  }
  if (value > new Date().toISOString().slice(0, 10)) {
    return Effect.fail(new KycValidationError({ message: 'Issue date cannot be in the future.' }));
  }
  return Effect.succeed(value);
};

function mapKycRepoError<A, R>(
  effect: Effect.Effect<A, SqlError, R>
): Effect.Effect<A, KycRepoError, R>;
function mapKycRepoError<A, R>(
  effect: Effect.Effect<A, SqlError | DBNotFoundError, R>
): Effect.Effect<A, KycRepoError | KycNotFoundError, R>;
function mapKycRepoError<A, R>(effect: Effect.Effect<A, SqlError | DBNotFoundError, R>) {
  return effect.pipe(
    Effect.catchTags({
      SqlError: (cause) => Effect.fail(new KycRepoError({ cause })),
      DBNotFoundError: (cause) =>
        Effect.fail(
          new KycNotFoundError({
            entity: cause.entity === 'kycDocument' ? 'document' : 'documentType'
          })
        )
    })
  );
}

const parseFutureDate = (value: string | null | undefined, required: boolean) => {
  if (!value) {
    return required
      ? Effect.fail(new KycValidationError({ message: 'Expiry date is required.' }))
      : Effect.succeed(null);
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date <= new Date()) {
    return Effect.fail(
      new KycValidationError({ message: 'Expiry date must be a valid future date.' })
    );
  }

  return Effect.succeed(date);
};

/** Both applicant roles have a document checklist; which types they may
 * submit is decided by the type's own `appliesToRole` below. */
const ensureApplicant = <T extends { user: { role: string | null } }>(
  userAndSession: T
): Effect.Effect<T & { user: { role: 'service-provider' | 'family' } }, KycValidationError> =>
  userAndSession.user.role === 'service-provider' || userAndSession.user.role === 'family'
    ? Effect.succeed(userAndSession as T & { user: { role: 'service-provider' | 'family' } })
    : Effect.fail(
        new KycValidationError({
          message: 'Only families and service providers can submit KYC documents.'
        })
      );

const ensureOwnFileKey = (userId: string, fileKey: string) =>
  fileKey.startsWith(`users/${userId}/`)
    ? Effect.void
    : Effect.fail(
        new KycValidationError({ message: 'File key does not belong to the authenticated user.' })
      );

/**
 * The expiry a document is stored with, once it is known to be acceptable:
 * a criminal record check must have an issue date inside the policy window,
 * which also sets when it stops counting.
 */
const acceptableExpiry = (
  documentType: KycDocumentType,
  issuedOn: string | null,
  expiryDate: Date | null
) =>
  Effect.gen(function* () {
    const validity = resolveDocumentValidity({
      type: documentType,
      issuedOn,
      expiryDate,
      validityMonths: yield* documentValidityMonths,
      today: toDateOnly(new Date())
    });
    return validity.ok
      ? validity.expiryDate
      : yield* Effect.fail(new KycValidationError({ message: validity.message }));
  });

/** The applicant an admin is acting for: they must exist and be screened. */
const findApplicant = (userId: string) =>
  Effect.gen(function* () {
    const users = yield* UserRepo;
    const found = yield* users.findById(userId).pipe(
      Effect.catchTags({
        SqlError: (cause) => Effect.fail(new KycRepoError({ cause })),
        DBNotFoundError: () => Effect.fail(new KycNotFoundError({ entity: 'user' }))
      })
    );
    if (found.role !== 'service-provider' && found.role !== 'family') {
      return yield* Effect.fail(
        new KycValidationError({
          message: 'Documents can only be attached for families and service providers.'
        })
      );
    }
    return { id: found.id, role: found.role as 'service-provider' | 'family' };
  });

/**
 * Uploading it (or an admin attaching it) supersedes having Credibled fetch
 * it: drop the matching item from the unpaid basket so nobody is charged for
 * a check that has just been provided. A paid order is left alone — the money
 * is spent and Credibled's result, when it lands, never overwrites a document
 * already on file. Best-effort: a failure here must not lose the document.
 */
const dropUnpaidBasketItem = (
  userId: string,
  role: 'service-provider' | 'family',
  documentTypeId: string
) =>
  Effect.gen(function* () {
    const orders = yield* CheckOrderRepo;
    const open = yield* orders.findOpen(userId, role);
    if (!open || open.status !== 'draft') {
      return;
    }
    const items = yield* orders.listItems(open.id);
    const queued = items.find((item) => item.documentTypeId === documentTypeId);
    if (queued) {
      yield* orders.removeItem(open.id, queued.id);
    }
  }).pipe(Effect.ignore);

const toDateString = (date: Date | null | undefined) => date?.toISOString() ?? null;
const toKycTypeResponse = (type: KycDocumentType) => ({
  ...type,
  createdAt: type.createdAt.toISOString(),
  updatedAt: type.updatedAt.toISOString(),
  deletedAt: toDateString(type.deletedAt)
});
const toKycDocResponse = (doc: KycDocument) => ({
  ...doc,
  reviewedAt: toDateString(doc.reviewedAt),
  expiryDate: toDateString(doc.expiryDate),
  createdAt: doc.createdAt.toISOString(),
  updatedAt: doc.updatedAt.toISOString(),
  deletedAt: toDateString(doc.deletedAt)
});

/**
 * A document type is either upload-only or a priced Credibled check — never
 * half-configured.
 *
 * Without this an admin could mark a type fetchable with no price and the
 * applicant would be quoted nothing for a check Poppynz still pays for.
 * Checked against the MERGED state so a partial PATCH can't sneak past it.
 */
const ensureFetchablePricing = (merged: {
  credibledCheckTypeValue: string | null;
  credibledCostCents: number | null;
}) => {
  if (merged.credibledCheckTypeValue !== null && merged.credibledCostCents === null) {
    return Effect.fail(
      new KycValidationError({
        message: 'Set a price before making a document type fetchable via Credibled.'
      })
    );
  }
  if (merged.credibledCheckTypeValue === null && merged.credibledCostCents !== null) {
    return Effect.fail(
      new KycValidationError({
        message: 'Only fetchable document types can carry a price.'
      })
    );
  }
  return Effect.void;
};

/**
 * One safety gate per role.
 *
 * Two gate types for the same role would put two checklist entries in front
 * of the applicant, both reading the same verdict. The partial unique index
 * is the backstop; this is the check that turns a violation into a message an
 * administrator can act on rather than a 500.
 */
const ensureSingleGate = (
  types: Array<KycDocumentType>,
  merged: { appliesToRole: KycDocumentType['appliesToRole']; isSafetyGate: boolean },
  excludingId: string | null
) => {
  if (!merged.isSafetyGate) {
    return Effect.void;
  }
  const clash = types.find(
    (type) =>
      type.id !== excludingId && type.isSafetyGate && type.appliesToRole === merged.appliesToRole
  );
  return clash
    ? Effect.fail(
        new KycDocumentTypeConflictError({
          message: `${clash.name} is already the safety gate for this role — a role has exactly one.`
        })
      )
    : Effect.void;
};

/**
 * Admin list order: the newest type first so the one just created is in
 * view, then everything else alphabetically by name. Ties on creation time
 * (bulk-seeded rows) fall back to name so the order is stable.
 */
export const orderKycDocumentTypesForAdmin = (types: ReadonlyArray<KycDocumentType>) => {
  const byName = (a: KycDocumentType, b: KycDocumentType) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  const newest = types.reduce<KycDocumentType | null>((best, type) => {
    if (!best) return type;
    const delta = type.createdAt.getTime() - best.createdAt.getTime();
    return delta > 0 || (delta === 0 && byName(type, best) < 0) ? type : best;
  }, null);
  if (!newest) return [];
  const rest = types.filter((type) => type !== newest).sort(byName);
  return [newest, ...rest];
};

export const listKycDocumentTypesRouteProgram = () =>
  Effect.gen(function* () {
    const repo = yield* KycDocumentTypeRepo;
    const types = yield* mapKycRepoError(repo.listActive());
    return orderKycDocumentTypesForAdmin(types).map(toKycTypeResponse);
  });

export const createKycDocumentTypeRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, kycDocTypeJsonError);
    const input = yield* validateKycDocumentTypeCreateInput(rawBody);
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { kycDocumentType: ['write'] })(authenticated);
    yield* ensureFetchablePricing({
      credibledCheckTypeValue: input.credibledCheckTypeValue ?? null,
      credibledCostCents: input.credibledCostCents ?? null
    });
    const repo = yield* KycDocumentTypeRepo;
    const appliesToRole = input.appliesToRole ?? 'service-provider';
    if (input.isSafetyGate) {
      const types = yield* mapKycRepoError(repo.listActive());
      yield* ensureSingleGate(types, { appliesToRole, isSafetyGate: true }, null);
    }
    const type = yield* mapKycRepoError(repo.create({ ...input, appliesToRole }));
    return toKycTypeResponse(type);
  });

export const updateKycDocumentTypeRouteProgram = (
  c: HonoContext<HonoEnv>,
  headers: Headers,
  id: string
) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, kycDocTypeJsonError);
    const input = yield* validateKycDocumentTypeUpdateInput(rawBody);
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { kycDocumentType: ['write'] })(authenticated);
    const repo = yield* KycDocumentTypeRepo;
    const current = yield* mapKycRepoError(repo.findActiveById(id));
    yield* ensureFetchablePricing({
      credibledCheckTypeValue:
        input.credibledCheckTypeValue !== undefined
          ? input.credibledCheckTypeValue
          : current.credibledCheckTypeValue,
      credibledCostCents:
        input.credibledCostCents !== undefined
          ? input.credibledCostCents
          : current.credibledCostCents
    });
    // Checked against the MERGED state, like pricing: a PATCH that only moves
    // the role, or only sets the flag, must not slip a second gate in.
    const merged = {
      appliesToRole: input.appliesToRole ?? current.appliesToRole,
      isSafetyGate: input.isSafetyGate ?? current.isSafetyGate
    };
    if (merged.isSafetyGate) {
      const types = yield* mapKycRepoError(repo.listActive());
      yield* ensureSingleGate(types, merged, id);
    }
    const type = yield* mapKycRepoError(repo.update(id, input));
    return toKycTypeResponse(type);
  });

export const deleteKycDocumentTypeRouteProgram = (headers: Headers, id: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { kycDocumentType: ['write'] })(authenticated);
    const repo = yield* KycDocumentTypeRepo;
    const type = yield* mapKycRepoError(repo.softDelete(id));
    return toKycTypeResponse(type);
  });

export const submitKycDocumentRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, kycDocJsonError);
    const input = yield* validateKycDocumentSubmitInput(rawBody);
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { kycDocument: ['write'] })(
      authenticated
    );
    const applicant = yield* ensureApplicant(userAndSession);
    const typeRepo = yield* KycDocumentTypeRepo;
    const documentType = yield* mapKycRepoError(typeRepo.findActiveById(input.documentTypeId));
    if (documentType.appliesToRole !== applicant.user.role) {
      return yield* Effect.fail(
        new KycValidationError({ message: 'KYC document type is not available for this role.' })
      );
    }
    // The safety-gate type is submitted through /safety-verification/document,
    // which also collects the issuing service and document number. Accepting
    // it here would create a second, parallel record that the safety gate
    // never reads.
    if (documentType.isSafetyGate) {
      return yield* Effect.fail(
        new KycValidationError({
          message: 'Submit this document through safety verification.'
        })
      );
    }

    yield* ensureOwnFileKey(applicant.user.id, input.fileKey);
    const issuedOn = yield* parseIssuedOn(input.issuedOn);
    // Accepted even while a paid Credibled order for the same check is in
    // flight: a helper who already holds a valid check need not wait for it.
    const expiryDate = yield* acceptableExpiry(
      documentType,
      issuedOn,
      yield* parseFutureDate(input.expiryDate, documentType.requiresExpiryDate)
    );
    const docRepo = yield* KycDocumentRepo;
    const doc = yield* mapKycRepoError(
      docRepo.submit({
        userId: applicant.user.id,
        documentTypeId: input.documentTypeId,
        filename: input.filename,
        fileKey: input.fileKey,
        expiryDate,
        issuedOn
      })
    );
    // A re-upload resets review, which can hide a credential-gated service.
    if (applicant.user.role === 'service-provider') {
      yield* scheduleProviderSearchReconcile(applicant.user.id);
    }

    yield* dropUnpaidBasketItem(applicant.user.id, applicant.user.role, input.documentTypeId);

    return toKycDocResponse(doc);
  });

/**
 * Where an admin uploads a file they are attaching for an applicant. The file
 * lands under the applicant's own prefix, checked against the applicant's
 * role, exactly as if they had uploaded it.
 */
export const createAdminKycUploadUrlRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, kycDocJsonError);
    const input = yield* validateAdminKycUploadUrlInput(rawBody);
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { kycDocument: ['review'] })(authenticated);
    const applicant = yield* findApplicant(input.userId);

    return yield* createUploadPresignForOwnerProgram(applicant, {
      target: 'kyc-document',
      documentTypeId: input.documentTypeId,
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes
    }).pipe(
      Effect.catchTags({
        UploadValidationError: (error) =>
          Effect.fail(new KycValidationError({ message: error.message })),
        UploadConfigError: (error) => Effect.fail(new KycUploadUrlError({ cause: error.cause })),
        UploadStorageError: (error) => Effect.fail(new KycUploadUrlError({ cause: error.cause }))
      })
    );
  });

/**
 * An admin attaches a document on an applicant's behalf and approves it in
 * the same step — e.g. a Credibled report they downloaded while the order is
 * still open because an unrelated check in it is pending. The same validity
 * rule as an applicant's own upload applies: an admin cannot attach a lapsed
 * criminal record check either.
 */
export const attachAdminKycDocumentRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, kycDocJsonError);
    const input = yield* validateAdminKycAttachInput(rawBody);
    const authenticated = yield* authenticate(headers);
    const admin = yield* requirePermissions(headers, { kycDocument: ['review'] })(authenticated);
    const applicant = yield* findApplicant(input.userId);

    const typeRepo = yield* KycDocumentTypeRepo;
    const documentType = yield* typeRepo
      .findActiveById(input.documentTypeId)
      .pipe((errors) => mapKycRepoError(errors));
    if (documentType.appliesToRole !== applicant.role) {
      return yield* Effect.fail(
        new KycValidationError({ message: 'KYC document type is not available for this role.' })
      );
    }
    // The gate's evidence lives on the safety-verification record, which has
    // its own review queue.
    if (documentType.isSafetyGate) {
      return yield* Effect.fail(
        new KycValidationError({ message: 'Submit this document through safety verification.' })
      );
    }

    yield* ensureOwnFileKey(applicant.id, input.fileKey);
    const issuedOn = yield* parseIssuedOn(input.issuedOn);
    const expiryDate = yield* acceptableExpiry(
      documentType,
      issuedOn,
      yield* parseFutureDate(input.expiryDate, documentType.requiresExpiryDate)
    );

    const docRepo = yield* KycDocumentRepo;
    const submitted = yield* docRepo
      .submit({
        userId: applicant.id,
        documentTypeId: documentType.id,
        filename: input.filename,
        fileKey: input.fileKey,
        expiryDate,
        issuedOn
      })
      .pipe((errors) => mapKycRepoError(errors));
    const approved = yield* docRepo
      .review(submitted.id, { status: 'approved', reason: null, reviewedBy: admin.user.id })
      .pipe((errors) => mapKycRepoError(errors));

    if (applicant.role === 'service-provider') {
      yield* scheduleProviderSearchReconcile(applicant.id);
    }
    yield* dropUnpaidBasketItem(applicant.id, applicant.role, documentType.id);

    return toKycDocResponse(approved);
  });

export const updateAdminKycDocumentRouteProgram = (
  c: HonoContext<HonoEnv>,
  headers: Headers,
  id: string
) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, kycDocJsonError);
    const input = yield* validateKycDocumentExpiryUpdateInput(rawBody);
    const authenticated = yield* authenticate(headers);
    // Admin-only: `write` is held by every applicant and carries no ownership.
    yield* requirePermissions(headers, { kycDocument: ['review'] })(authenticated);
    const docRepo = yield* KycDocumentRepo;
    const existing = yield* mapKycRepoError(docRepo.findByIdWithType(id));
    const expiryDate = yield* parseFutureDate(
      input.expiryDate,
      existing.documentType.requiresExpiryDate
    );
    const doc = yield* mapKycRepoError(docRepo.updateExpiryDate(id, expiryDate));
    return toKycDocResponse(doc);
  });

/**
 * An admin approves or rejects ONE document (UAT #27): the reviewer and the
 * time are recorded, a rejection carries a reason the applicant sees.
 * Approval of the whole account then requires every required document to be
 * approved (see approval-readiness). Approving a credential can make a
 * gated service (PSW) visible, so the helper is re-indexed.
 */
export const reviewAdminKycDocumentRouteProgram = (
  c: HonoContext<HonoEnv>,
  headers: Headers,
  id: string
) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, kycDocJsonError);
    const input = yield* validateKycDocumentReviewInput(rawBody);
    const authenticated = yield* authenticate(headers);
    const admin = yield* requirePermissions(headers, { kycDocument: ['review'] })(authenticated);
    const reason = input.reason?.trim() ?? '';
    if (input.decision === 'reject' && reason.length === 0) {
      return yield* Effect.fail(
        new KycValidationError({ message: 'A rejection must say why — the applicant sees this.' })
      );
    }
    const docRepo = yield* KycDocumentRepo;
    const existing = yield* docRepo.findByIdWithType(id).pipe((errors) => mapKycRepoError(errors));
    if (existing.deletedAt !== null) {
      return yield* Effect.fail(new KycNotFoundError({ entity: 'document' }));
    }
    const doc = yield* docRepo
      .review(id, {
        status: input.decision === 'approve' ? 'approved' : 'rejected',
        reason: reason.length > 0 ? reason : null,
        reviewedBy: admin.user.id
      })
      .pipe((errors) => mapKycRepoError(errors));
    if (existing.documentType.appliesToRole === 'service-provider') {
      yield* scheduleProviderSearchReconcile(doc.userId);
    }
    return toKycDocResponse(doc);
  });

// The admin document viewer renders the file in-browser only: short-lived
// presigned URL, inline disposition — no download affordance on our side.
export const getAdminKycDocumentFileUrlRouteProgram = (headers: Headers, id: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { kycDocument: ['read'] })(authenticated);
    const docRepo = yield* KycDocumentRepo;
    const doc = yield* mapKycRepoError(docRepo.findByIdWithType(id));
    if (!doc.fileKey) {
      return yield* Effect.fail(new KycFileMissingError());
    }
    const objectStorage = yield* ObjectStorage;
    const buckets = yield* objectBucketsConfig.pipe(
      Effect.mapError((cause) => new KycFileUrlError({ cause }))
    );
    const presigned = yield* objectStorage
      .createPresignedGetUrl({
        bucket: buckets.kycBucket,
        key: doc.fileKey,
        expiresInSeconds: fileViewUrlTtlSeconds,
        contentDisposition: 'inline'
      })
      .pipe(Effect.mapError((cause) => new KycFileUrlError({ cause })));

    return {
      url: presigned.url,
      expiresAt: presigned.expiresAt.toISOString(),
      document: {
        id: doc.id,
        userId: doc.userId,
        filename: doc.filename,
        status: doc.status,
        expiryDate: toDateString(doc.expiryDate),
        issuedOn: doc.issuedOn,
        reviewedAt: toDateString(doc.reviewedAt),
        submittedAt: doc.createdAt.toISOString()
      },
      documentType: {
        id: doc.documentType.id,
        name: doc.documentType.name,
        requiresExpiryDate: doc.documentType.requiresExpiryDate
      }
    };
  });

export type KycDocsRouteError =
  | Effect.Effect.Error<ReturnType<typeof listKycDocumentTypesRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof createKycDocumentTypeRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof updateKycDocumentTypeRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof deleteKycDocumentTypeRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof submitKycDocumentRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof updateAdminKycDocumentRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof getAdminKycDocumentFileUrlRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof reviewAdminKycDocumentRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof createAdminKycUploadUrlRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof attachAdminKycDocumentRouteProgram>>;

const kycDocsErrorToResponse = (c: HonoContext<HonoEnv>, error: KycDocsRouteError) => {
  if (isAuthError(error)) return authErrorToResponse(c, error);
  if (isRequestValidationError(error)) return requestValidationErrorToResponse(c, error);

  switch (error._tag) {
    case 'KycValidationError':
      return c.json(
        { error: { code: 'INVALID_KYC_DOCUMENT' as const, message: error.message } },
        400
      );
    case 'KycNotFoundError':
      return c.json(
        {
          error: {
            code:
              error.entity === 'document'
                ? ('KYC_DOCUMENT_NOT_FOUND' as const)
                : error.entity === 'user'
                  ? ('USER_NOT_FOUND' as const)
                  : ('KYC_DOCUMENT_TYPE_NOT_FOUND' as const),
            message:
              error.entity === 'document'
                ? 'KYC document was not found.'
                : error.entity === 'user'
                  ? 'User was not found.'
                  : 'KYC document type was not found.'
          }
        },
        404
      );
    case 'KycUploadUrlError':
      return c.json(
        {
          error: {
            code: 'KYC_UPLOAD_URL_FAILED' as const,
            message: 'Unable to prepare the upload.'
          }
        },
        502
      );
    case 'KycDocumentTypeConflictError':
      return c.json(
        { error: { code: 'KYC_DOCUMENT_TYPE_CONFLICT' as const, message: error.message } },
        409
      );
    case 'KycRepoError':
      return c.json(
        {
          error: {
            code: 'KYC_REPO_ERROR' as const,
            message: 'Unable to process KYC document request.'
          }
        },
        500
      );
    case 'KycFileMissingError':
      return c.json(
        {
          error: {
            code: 'KYC_DOCUMENT_FILE_MISSING' as const,
            message: 'KYC document has no stored file.'
          }
        },
        404
      );
    case 'KycFileUrlError':
      return c.json(
        {
          error: {
            code: 'KYC_FILE_URL_FAILED' as const,
            message: 'Unable to create a file view link.'
          }
        },
        502
      );
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <T>(c: HonoContext<HonoEnv>, exit: Exit.Exit<T, KycDocsRouteError>) =>
  Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) {
        return kycDocsErrorToResponse(c, failure.value);
      }

      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });

export async function listKycDocumentTypesHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(listKycDocumentTypesRouteProgram());
  return exitToResponse(c, exit);
}

export async function createKycDocumentTypeHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(createKycDocumentTypeRouteProgram(c, headers));
  return exitToResponse(c, exit);
}

export async function updateKycDocumentTypeHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(updateKycDocumentTypeRouteProgram(c, headers, id));
  return exitToResponse(c, exit);
}

export async function deleteKycDocumentTypeHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(deleteKycDocumentTypeRouteProgram(headers, id));
  return exitToResponse(c, exit);
}

export async function submitKycDocumentHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(submitKycDocumentRouteProgram(c, headers));
  return exitToResponse(c, exit);
}

export async function updateAdminKycDocumentHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(updateAdminKycDocumentRouteProgram(c, headers, id));
  return exitToResponse(c, exit);
}

export async function getAdminKycDocumentFileUrlHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(getAdminKycDocumentFileUrlRouteProgram(headers, id));
  return exitToResponse(c, exit);
}

export async function createAdminKycUploadUrlHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(
    createAdminKycUploadUrlRouteProgram(c, c.req.raw.headers)
  );
  return exitToResponse(c, exit);
}

export async function attachAdminKycDocumentHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const exit = await runtime.runPromiseExit(
    attachAdminKycDocumentRouteProgram(c, c.req.raw.headers)
  );
  return exitToResponse(c, exit);
}

export async function reviewAdminKycDocumentHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(
    reviewAdminKycDocumentRouteProgram(c, c.req.raw.headers, id)
  );
  return exitToResponse(c, exit);
}

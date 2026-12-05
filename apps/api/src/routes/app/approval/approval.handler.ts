import {
  ApprovalRepo,
  CheckOrderRepo,
  SafetyAuditRepo,
  SafetyVerificationRepo,
  ApprovalRequestRepo,
  DBNotFoundError,
  ServiceOfferedRepo,
  UserProfileRepo,
  UserRepo
} from '@repo/db';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import { addMonths, isVerified, toDateOnly } from '@/api/lib/safety-verification';
import { documentValidityMonths } from '@/api/lib/kyc-document-validity';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  isAuthError,
  requirePermissions,
  type UserAndSession
} from '@/api/lib/effect-auth';
import {
  approvalJsonError,
  validateApprovalInput,
  validateApprovalRevokeInput,
  type ApprovalInput
} from './approval.validator';
import {
  isRequestValidationError,
  parseJsonBody,
  requestValidationErrorToResponse
} from '@/api/lib/schema-validator';
import type { SqlError } from '@effect/sql/SqlError';
import { Mailer, sendMailBestEffort, toMailLocale } from '@/api/lib/mailer';
import { userMailLocale } from '@/api/lib/mail-locale';
import { scheduleProviderSearchReconcile } from '@/api/lib/provider-search-jobs';
import { scheduleFamilySearchReconcile } from '@/api/lib/family-search-jobs';
import { applicantRoleOf, type ApplicantRole } from '@/api/lib/approval-gate';
import {
  type ApprovalBlocker,
  approvalBlockers,
  attestableCriminalCheck,
  describeBlocker
} from '@/api/lib/approval-readiness';
import { loadOneHelperVetting } from '@/api/lib/helper-vetting';
import { loadChecklist } from '@/api/lib/onboarding-checklist';
import { publishNotificationBestEffort } from '@repo/notify';

export class ApprovalRepoError extends Data.TaggedError('ApprovalRepoError')<{ cause: SqlError }> {}
export class ApprovalRequestMismatchError extends Data.TaggedError(
  'ApprovalRequestMismatchError'
)<{}> {}
export class ApprovalRequestNotFoundError extends Data.TaggedError('ApprovalRequestNotFoundError')<{
  id: string;
}> {}
export class ApprovalEligibilityError extends Data.TaggedError('ApprovalEligibilityError')<{
  message: string;
}> {}
/** UAT #25/#30: a required document (missing, rejected or not yet reviewed),
 * the helper's required photo or the helper's vetting stands in the way. The request stays in the
 * queue, flagged; nothing is approved. */
export class ApprovalIncompleteError extends Data.TaggedError('ApprovalIncompleteError')<{
  blockers: Array<ApprovalBlocker>;
}> {}
/** Approving past an open Credibled order, or on an attested criminal record
 * check, needs the admin's reason for the audit log. */
export class ApprovalReasonRequiredError extends Data.TaggedError(
  'ApprovalReasonRequiredError'
)<{}> {}

/** Approval and approval-request ids are UUIDs; anything else names nothing.
 * Checked before the database, whose uuid cast would otherwise 500. */
const isUuid = Schema.is(Schema.UUID);

/** Re-indexes the side of the marketplace the applicant is listed on. */
const scheduleSearchReconcile = (role: ApplicantRole, userId: string) =>
  role === 'family'
    ? scheduleFamilySearchReconcile(userId)
    : scheduleProviderSearchReconcile(userId);

export const createApprovalProgram = (userAndSession: UserAndSession, input: ApprovalInput) =>
  Effect.gen(function* () {
    const approvalRepo = yield* ApprovalRepo;
    const approvalRequestRepo = yield* ApprovalRequestRepo;
    if (!isUuid(input.approvalRequestId)) {
      return yield* Effect.fail(new ApprovalRequestNotFoundError({ id: input.approvalRequestId }));
    }
    const approvalRequest = yield* approvalRequestRepo.findById(input.approvalRequestId).pipe(
      Effect.catchTags({
        SqlError: (cause) => Effect.fail(new ApprovalRepoError({ cause })),
        DBNotFoundError: () =>
          Effect.fail(new ApprovalRequestNotFoundError({ id: input.approvalRequestId }))
      })
    );

    if (approvalRequest.userId !== input.userId) {
      return yield* Effect.fail(new ApprovalRequestMismatchError());
    }

    const profileRepo = yield* UserProfileRepo;
    const serviceRepo = yield* ServiceOfferedRepo;
    const [profile, services] = yield* Effect.all(
      [
        profileRepo.findByUserId(input.userId),
        // Only services families can actually see count towards "something
        // to offer" — a custom service still awaiting review does not.
        serviceRepo.listPublishableByUserIds([input.userId])
      ],
      { concurrency: 'unbounded' }
    ).pipe(
      Effect.catchTags({
        SqlError: (cause) => Effect.fail(new ApprovalRepoError({ cause })),
        DBNotFoundError: () =>
          Effect.fail(new ApprovalEligibilityError({ message: 'Applicant profile was not found.' }))
      })
    );

    const role = applicantRoleOf(profile.role);
    if (role === null) {
      return yield* Effect.fail(
        new ApprovalEligibilityError({
          message: 'Only families and service providers are approved.'
        })
      );
    }

    // A helper is approved to be booked, so their listing must be complete:
    // a location to be found by and something to offer. A family's approval
    // rests on documents and the safety verdict alone.
    if (role === 'service-provider') {
      if (typeof profile.latitude !== 'number' || typeof profile.longitude !== 'number') {
        return yield* Effect.fail(
          new ApprovalEligibilityError({
            message: 'Provider must save a location before approval.'
          })
        );
      }

      if (services.length === 0) {
        return yield* Effect.fail(
          new ApprovalEligibilityError({
            message: 'Provider must have at least one active service before approval.'
          })
        );
      }
    }

    const { checklist } = yield* loadChecklist(input.userId, role).pipe(
      Effect.catchTag('SqlError', (cause) => Effect.fail(new ApprovalRepoError({ cause })))
    );
    const vetting =
      role === 'service-provider'
        ? yield* loadOneHelperVetting(input.userId).pipe(
            Effect.catchTag('SqlError', (cause) => Effect.fail(new ApprovalRepoError({ cause })))
          )
        : null;
    const blockers = approvalBlockers({ role, profile, checklist, vetting });
    if (blockers.length > 0) {
      return yield* Effect.fail(new ApprovalIncompleteError({ blockers }));
    }

    // Nobody becomes approved — and therefore searchable — without a current
    // safety verification. Enforcing it HERE rather than only in the search
    // index means the one rule covers discovery, reach-out and bookings at
    // once: the index eligibility already keys off a live approval.
    //
    // With no verdict at all, an approved REQUIRED criminal record check is
    // enough: the admin attests it and the verdict is recorded from it. A
    // Credibled order still open (say, on an optional credential) never holds
    // approval up; it stays attached and its result still reaches the admin.
    const safetyRepo = yield* SafetyVerificationRepo;
    const orderRepo = yield* CheckOrderRepo;
    const [verification, openOrder] = yield* Effect.all([
      safetyRepo.findLive(input.userId, role),
      orderRepo.findOpen(input.userId, role)
    ]).pipe(Effect.catchTag('SqlError', (cause) => Effect.fail(new ApprovalRepoError({ cause }))));
    const now = new Date();
    const attested = verification === null ? attestableCriminalCheck(checklist) : null;
    if (!isVerified(verification, toDateOnly(now)) && attested === null) {
      return yield* Effect.fail(
        new ApprovalEligibilityError({
          message: 'Applicant must complete Poppynz safety verification before approval.'
        })
      );
    }
    if ((openOrder !== null || attested !== null) && !input.reason) {
      return yield* Effect.fail(new ApprovalReasonRequiredError());
    }

    const audit = yield* SafetyAuditRepo;
    const reason = input.reason ?? '';
    if (attested) {
      const months = yield* documentValidityMonths;
      const recordedExpiry = attested.document?.expiryDate;
      yield* safetyRepo
        .create({
          userId: input.userId,
          role,
          status: 'verified',
          route: 'admin_attested',
          checkOrderId: openOrder?.id ?? null,
          // An upload's expiry already follows the policy window; a document
          // without one counts from when it was submitted.
          expiresOn: recordedExpiry
            ? toDateOnly(new Date(recordedExpiry))
            : toDateOnly(addMonths(new Date(attested.document?.submittedAt ?? now), months)),
          reviewedBy: userAndSession.user.id,
          reviewedAt: now,
          decisionReason: reason
        })
        .pipe(Effect.mapError((cause) => new ApprovalRepoError({ cause })));
    }
    for (const action of [
      ...(attested ? (['verdict_attested'] as const) : []),
      ...(openOrder ? (['approved_with_open_order'] as const) : [])
    ]) {
      yield* audit
        .record({
          userId: input.userId,
          actorUserId: userAndSession.user.id,
          action,
          checkOrderId: openOrder?.id ?? null,
          reason
        })
        .pipe(Effect.mapError((cause) => new ApprovalRepoError({ cause })));
    }

    const [approval] = yield* Effect.all([
      approvalRepo
        .create({
          userId: input.userId,
          approvalRequestId: input.approvalRequestId,
          status: 'approved',
          approvedBy: userAndSession.user.id,
          expiresAt: input.expiresAt
        })
        .pipe(Effect.mapError((cause) => new ApprovalRepoError({ cause }))),

      approvalRequestRepo.markApproved(input.approvalRequestId, userAndSession.user.id).pipe(
        Effect.catchTags({
          SqlError: (cause) => Effect.fail(new ApprovalRepoError({ cause })),
          DBNotFoundError: () =>
            Effect.fail(new ApprovalRequestNotFoundError({ id: input.approvalRequestId }))
        })
      )
    ]);
    const response = {
      id: approval.id,
      userId: approval.userId,
      approvalRequestId: approval.approvalRequestId,
      approvedBy: approval.approvedBy,
      expiresAt: approval.expiresAt.toISOString()
    };

    // Indexing on grant is still required; expiry needs no delayed job — the
    // search read path filters on the approval's expiry and re-verifies in
    // the DB, on both sides of the marketplace.
    yield* scheduleSearchReconcile(role, response.userId);

    const mailer = yield* Mailer;
    yield* sendMailBestEffort(
      'approval granted',
      mailer.sendApprovalGranted({
        email: profile.email,
        name: profile.firstName || null,
        role,
        expiresAt: approval.expiresAt,
        locale: toMailLocale(profile.language)
      })
    );
    yield* publishNotificationBestEffort(approval.userId, {
      type: 'approval.decided',
      payload: {
        approvalRequestId: input.approvalRequestId,
        status: 'approved',
        reason: null,
        expiresAt: approval.expiresAt.toISOString()
      }
    });

    return response;
  });

export class ApprovalNotFoundError extends Data.TaggedError('ApprovalNotFoundError')<{
  id: string;
}> {}

// Revokes a live approval before its expiry (status → rejected, reason kept
// for the applicant). No reconcile needed: both search read paths re-verify
// approvals in the DB, and lazy repair deletes the stale index doc the next
// time a search nominates this applicant.
export const revokeApprovalProgram = (id: string, reason: string) =>
  Effect.gen(function* () {
    const approvalRepo = yield* ApprovalRepo;
    if (!isUuid(id)) {
      return yield* Effect.fail(new ApprovalNotFoundError({ id }));
    }
    const revoked = yield* approvalRepo.revoke(id, reason).pipe(
      Effect.catchTags({
        SqlError: (cause) => Effect.fail(new ApprovalRepoError({ cause })),
        DBNotFoundError: () => Effect.fail(new ApprovalNotFoundError({ id }))
      })
    );

    yield* sendMailBestEffort(
      'approval revoked',
      Effect.gen(function* () {
        const userRepo = yield* UserRepo;
        const mailer = yield* Mailer;
        const applicant = yield* userRepo.findById(revoked.userId);
        const locale = yield* userMailLocale(revoked.userId);
        yield* mailer.sendApprovalRevoked({
          email: applicant.email,
          name: applicant.name || null,
          role: applicantRoleOf(applicant.role) ?? 'service-provider',
          reason,
          locale
        });
      })
    );
    yield* publishNotificationBestEffort(revoked.userId, {
      type: 'approval.revoked',
      payload: { approvalId: revoked.id, reason }
    });

    return {
      id: revoked.id,
      userId: revoked.userId,
      approvalRequestId: revoked.approvalRequestId,
      status: revoked.status,
      reason: revoked.reason,
      expiresAt: revoked.expiresAt.toISOString()
    };
  });

export type ApprovalError = Effect.Effect.Error<ReturnType<typeof createApprovalProgram>>;
export type ApprovalRevokeError = Effect.Effect.Error<ReturnType<typeof revokeApprovalProgram>>;

const approvalErrorToResponse = (c: HonoContext<HonoEnv>, error: ApprovalError) => {
  switch (error._tag) {
    case 'ApprovalRequestNotFoundError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_REQUEST_NOT_FOUND' as const,
            message: 'Approval request was not found.'
          }
        },
        404
      );
    case 'ApprovalRequestMismatchError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_REQUEST_MISMATCH' as const,
            message: 'Approval request does not belong to the target user.'
          }
        },
        400
      );
    case 'ApprovalEligibilityError':
      return c.json(
        { error: { code: 'APPROVAL_ELIGIBILITY_FAILED' as const, message: error.message } },
        400
      );
    case 'ApprovalIncompleteError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_INCOMPLETE' as const,
            message: `This account can't be approved yet: ${error.blockers
              .map(describeBlocker)
              .join('; ')}.`,
            blockers: error.blockers
          }
        },
        422
      );
    case 'ApprovalReasonRequiredError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_REASON_REQUIRED' as const,
            message:
              'Give a reason: this approval goes ahead of an open Credibled order or attests the criminal record check.'
          }
        },
        422
      );
    case 'ApprovalRepoError':
      return c.json(
        { error: { code: 'APPROVAL_FAILED' as const, message: 'Unable to create approval.' } },
        500
      );
    default:
      return handleNever(c, error);
  }
};

const isApprovalError = (error: unknown): error is ApprovalError =>
  error instanceof ApprovalRepoError ||
  error instanceof ApprovalRequestMismatchError ||
  error instanceof ApprovalRequestNotFoundError ||
  error instanceof ApprovalEligibilityError ||
  error instanceof ApprovalIncompleteError ||
  error instanceof ApprovalReasonRequiredError;

export async function revokeApprovalHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(
    Effect.gen(function* () {
      const rawBody = yield* parseJsonBody(c, approvalJsonError);
      const input = yield* validateApprovalRevokeInput(rawBody);
      const authenticated = yield* authenticate(headers);
      yield* requirePermissions(headers, { approval: ['write'] })(authenticated);

      return yield* revokeApprovalProgram(id, input.reason);
    })
  );

  return Exit.match(exit, {
    onSuccess: (approval) => c.json(approval),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) {
        if (isAuthError(failure.value)) return authErrorToResponse(c, failure.value);
        if (isRequestValidationError(failure.value))
          return requestValidationErrorToResponse(c, failure.value);
        if (failure.value instanceof ApprovalNotFoundError) {
          return c.json(
            {
              error: {
                code: 'APPROVAL_NOT_FOUND' as const,
                message: 'No active approval was found to revoke.'
              }
            },
            404
          );
        }
        if (failure.value instanceof ApprovalRepoError) {
          return c.json(
            { error: { code: 'APPROVAL_FAILED' as const, message: 'Unable to revoke approval.' } },
            500
          );
        }
      }
      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });
}

export async function createApprovalHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(
    Effect.gen(function* () {
      const rawBody = yield* parseJsonBody(c, approvalJsonError);
      const input = yield* validateApprovalInput(rawBody);
      const authenticated = yield* authenticate(headers);
      const userAndSession = yield* requirePermissions(headers, { approval: ['write'] })(
        authenticated
      );

      return yield* createApprovalProgram(userAndSession, input);
    })
  );

  return Exit.match(exit, {
    onSuccess: (approval) => c.json(approval),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) {
        if (isAuthError(failure.value)) return authErrorToResponse(c, failure.value);
        if (isRequestValidationError(failure.value))
          return requestValidationErrorToResponse(c, failure.value);
        if (isApprovalError(failure.value)) return approvalErrorToResponse(c, failure.value);
      }
      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });
}

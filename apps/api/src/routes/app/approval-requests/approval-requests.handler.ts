import type { SqlError } from '@effect/sql/SqlError';
import {
  ApprovalRepo,
  ApprovalRequestRepo,
  CheckOrderRepo,
  SafetyVerificationRepo,
  DBNotFoundError,
  KycDocumentTypeRepo,
  ApplicantInterviewRepo,
  ServiceNeededRepo,
  UserProfileRepo,
  UserRepo,
  VouchRepo
} from '@repo/db';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import { applicantRoleOf, type ApplicantRole } from '@/api/lib/approval-gate';
import { Mailer, sendMailBestEffort, toMailLocale } from '@/api/lib/mailer';
import { userMailLocale } from '@/api/lib/mail-locale';
import { loadChecklist, loadChecklistWithTypes } from '@/api/lib/onboarding-checklist';
import {
  type ApprovalBlocker,
  approvalBlockers,
  attestableCriminalCheck,
  describeBlocker,
  paidCheckStatuses,
  submissionBlockers,
  waiveBlockersForChecksInProgress,
  waiveCoveredSafetyGate
} from '@/api/lib/approval-readiness';
import { parseJsonBody, requestValidationErrorToResponse } from '@/api/lib/schema-validator';
import { isVerified, toDateOnly } from '@/api/lib/safety-verification';
import { credibledCheckTypeLabel } from '@repo/credibled/check-types';
import { helperVettingFrom, loadHelperVetting } from '@/api/lib/helper-vetting';
import { summariseVouches } from '@/api/lib/vouches';
import { toAdminVouch } from '../vouches/vouches.handler';
import {
  approvalRequestJsonError,
  validateApprovalRequestRejectInput,
  validateGeneralRemarksInput
} from './approval-requests.validator';
import { publishNotificationBestEffort } from '@repo/notify';

class ApprovalRequestValidationError extends Data.TaggedError('ApprovalRequestValidationError')<{
  message: string;
}> {}
class ApprovalRequestAlreadySubmittedError extends Data.TaggedError(
  'ApprovalRequestAlreadySubmittedError'
)<{}> {}
/** UAT #12: submitting with a required document (or a helper's photo)
 * missing is refused — the request could only be rejected. */
export class ApprovalRequestIncompleteError extends Data.TaggedError(
  'ApprovalRequestIncompleteError'
)<{ blockers: Array<ApprovalBlocker> }> {}

// Families and helpers go through the same approval; admins never apply.
const ensureApplicant = <T extends { user: { role: string | null } }>(userAndSession: T) => {
  const role = applicantRoleOf(userAndSession.user.role);
  return role
    ? Effect.succeed({ userAndSession, role })
    : Effect.fail(
        new ApprovalRequestValidationError({
          message: 'Only families and service providers can submit approval requests.'
        })
      );
};

/** A stored role that is neither applicant role means a legacy or corrupt
 * row; presenting it as a helper keeps the admin queue rendering. */
const roleOrProvider = (role: string | null | undefined): ApplicantRole =>
  applicantRoleOf(role) ?? 'service-provider';

const toRequestResponse = <
  T extends {
    reviewedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    generalRemarksUpdatedAt: Date | null;
  }
>(
  request: T
) => ({
  ...request,
  reviewedAt: request.reviewedAt?.toISOString() ?? null,
  createdAt: request.createdAt.toISOString(),
  updatedAt: request.updatedAt.toISOString(),
  generalRemarksUpdatedAt: request.generalRemarksUpdatedAt?.toISOString() ?? null
});

/** Document types covered by a Credibled check the applicant has paid for
 * and that has not finished yet (R11). */
const documentTypesBeingChecked = (userId: string, role: ApplicantRole) =>
  Effect.gen(function* () {
    const orders = yield* CheckOrderRepo;
    const open = yield* orders.findOpen(userId, role);
    if (open === null || !(paidCheckStatuses as ReadonlyArray<string>).includes(open.status)) {
      return new Set<string>();
    }
    const items = yield* orders.listItems(open.id);
    // A check marked not applicable is no longer evidence on its way.
    return new Set(
      items.filter((item) => !item.notApplicableAt).map((item) => item.documentTypeId)
    );
  });

export const createApprovalRequestRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { approvalRequest: ['write'] })(
      authenticated
    );
    const { userAndSession: provider, role } = yield* ensureApplicant(userAndSession);
    const repo = yield* ApprovalRequestRepo;
    const existingSubmitted = yield* repo.findSubmittedByUserId(provider.user.id).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.succeed(null)
      })
    );

    if (existingSubmitted) {
      return yield* Effect.fail(new ApprovalRequestAlreadySubmittedError());
    }

    const profileRepo = yield* UserProfileRepo;
    const [profile, { checklist, warnings }] = yield* Effect.all(
      [profileRepo.findByUserId(provider.user.id), loadChecklist(provider.user.id, role)],
      { concurrency: 'unbounded' }
    );
    const blockers = waiveBlockersForChecksInProgress(
      // Vetting never blocks submitting (vouches and the call come while the
      // request waits), so it is not loaded here.
      submissionBlockers({ role, profile, checklist, vetting: null }),
      yield* documentTypesBeingChecked(provider.user.id, role)
    );
    if (blockers.length > 0) {
      return yield* Effect.fail(new ApprovalRequestIncompleteError({ blockers }));
    }
    const request = yield* repo.createSubmitted(provider.user.id);

    const mailer = yield* Mailer;
    yield* sendMailBestEffort(
      'approval-request submitted',
      mailer.sendApprovalRequestSubmitted({
        email: provider.user.email,
        name: provider.user.name || null,
        role,
        locale: toMailLocale(profile.language)
      })
    );
    // Admin-facing: stays English.
    yield* sendMailBestEffort(
      'approval-request admin notification',
      mailer.sendAdminApprovalRequestSubmitted({
        applicantName: provider.user.name || null,
        applicantEmail: provider.user.email,
        role
      })
    );

    return { id: request.id, status: request.status, warnings };
  });

export const listAdminApprovalRequestsRouteProgram = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { approvalRequest: ['read'] })(authenticated);
    const repo = yield* ApprovalRequestRepo;
    const typeRepo = yield* KycDocumentTypeRepo;
    const [requests, counts, types] = yield* Effect.all(
      [repo.listWithApplicant(50), repo.countByStatus(), typeRepo.listActive()],
      { concurrency: 'unbounded' }
    );

    // Warnings reflect the applicant's CURRENT checklist (a doc uploaded after
    // submission clears the warning) — one lookup per distinct applicant,
    // built for that applicant's role since each role owes its own documents.
    const roleByUser = new Map(
      requests.map((request) => [request.userId, roleOrProvider(request.applicant.role)] as const)
    );
    // Vouches and vetting only apply to helpers; two queries for the page.
    const helperIds = [...roleByUser.entries()]
      .filter(([, role]) => role === 'service-provider')
      .map(([userId]) => userId);
    const vouchRepo = yield* VouchRepo;
    const vouches = yield* vouchRepo.listForApplicants(helperIds);
    const vettingByUser = yield* loadHelperVetting(helperIds);
    const now = new Date();
    const vouchesByUser = new Map(
      helperIds.map((userId) => [
        userId,
        summariseVouches(
          vouches.filter((vouch) => vouch.applicantUserId === userId),
          now
        )
      ])
    );

    const profileRepo = yield* UserProfileRepo;
    const stateByUser = new Map(
      yield* Effect.forEach(
        [...roleByUser.entries()],
        ([userId, role]) =>
          Effect.all([
            loadChecklistWithTypes(types, role)(userId),
            profileRepo
              .findByUserId(userId)
              .pipe(Effect.catchTag('DBNotFoundError', () => Effect.succeed(null)))
          ]).pipe(
            Effect.map(
              ([state, profile]) =>
                [
                  userId,
                  {
                    warnings: state.warnings,
                    // Flag, don't approve: the queue shows what blocks it.
                    blockers: approvalBlockers({
                      role,
                      profile: { image: profile?.image ?? null },
                      checklist: state.checklist,
                      vetting: vettingByUser.get(userId) ?? null
                    })
                  }
                ] as const
            )
          ),
        { concurrency: 5 }
      )
    );

    return {
      requests: requests.map((request) => ({
        ...toRequestResponse(request),
        applicant: { ...request.applicant, role: roleOrProvider(request.applicant.role) },
        warnings: stateByUser.get(request.userId)?.warnings ?? {
          missingRequiredDocuments: [],
          missingServicesOffered: false
        },
        approvalBlockers: (stateByUser.get(request.userId)?.blockers ?? []).map((blocker) => ({
          ...blocker,
          message: describeBlocker(blocker)
        })),
        vouches: vouchesByUser.get(request.userId) ?? {
          counting: 0,
          countingFamilies: 0,
          countingHelpers: 0,
          hasConcern: false
        },
        vetting: vettingByUser.get(request.userId) ?? null,
        hasGeneralRemarks: (request.generalRemarks ?? '').trim().length > 0
      })),
      counts: { ...counts, total: counts.submitted + counts.approved + counts.rejected }
    };
  });

const isUuid = Schema.is(Schema.UUID);

/** A malformed id can't name an approval request: 404 (the same as an
 * unknown one) without asking the database, which would 500 on the cast. */
const requireApprovalRequestId = (id: string) =>
  isUuid(id)
    ? Effect.succeed(id)
    : Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: id }));

export const getAdminApprovalRequestRouteProgram = (headers: Headers, id: string) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    yield* requirePermissions(headers, { approvalRequest: ['read'] })(authenticated);
    yield* requireApprovalRequestId(id);
    const requestRepo = yield* ApprovalRequestRepo;
    const profileRepo = yield* UserProfileRepo;
    const approvalRepo = yield* ApprovalRepo;
    const needsRepo = yield* ServiceNeededRepo;
    const request = yield* requestRepo.findById(id);
    const profile = yield* profileRepo.findByUserId(request.userId);
    const role = roleOrProvider(profile.role);
    const [{ checklist, services, warnings }, currentApproval, servicesNeeded, vouches, interview] =
      yield* Effect.all(
        [
          loadChecklist(request.userId, role),
          approvalRepo
            .findCurrentByUserId(request.userId)
            .pipe(Effect.catchTag('DBNotFoundError', () => Effect.succeed(null))),
          // A family lists what it needs rather than what it offers; the
          // reviewer sees it for context, it is not a condition of approval.
          role === 'family' ? needsRepo.listByUserId(request.userId) : Effect.succeed([]),
          // Vouches only apply to helpers.
          role === 'service-provider'
            ? VouchRepo.pipe(Effect.flatMap((repo) => repo.listForApplicants([request.userId])))
            : Effect.succeed([]),
          // So is the admin's onboarding interview, which vets in their place.
          role === 'service-provider'
            ? ApplicantInterviewRepo.pipe(Effect.flatMap((repo) => repo.findLive(request.userId)))
            : Effect.succeed(null)
        ],
        { concurrency: 'unbounded' }
      );
    const now = new Date();
    const vetting = role === 'service-provider' ? helperVettingFrom(vouches, interview, now) : null;
    // What approving will need on the safety side: a verdict, or an approved
    // criminal record check to attest — and a reason whenever it goes ahead
    // of an open Credibled order or attests.
    const orderRepo = yield* CheckOrderRepo;
    const [verification, openOrder] = yield* Effect.all([
      SafetyVerificationRepo.pipe(Effect.flatMap((repo) => repo.findLive(request.userId, role))),
      orderRepo.findOpen(request.userId, role)
    ]);
    const orderItems = openOrder ? yield* orderRepo.listItems(openOrder.id) : [];
    const attested = verification === null ? attestableCriminalCheck(checklist) : null;
    const typeName = new Map(checklist.map((entry) => [entry.documentTypeId, entry]));
    return {
      approvalRequest: toRequestResponse(request),
      vouches: vouches.map((vouch) => toAdminVouch(vouch, now)),
      vetting,
      // Internal to admins: never shown to the helper or to families.
      interviewNote: interview?.note ?? null,
      applicantRole: role,
      currentApproval: currentApproval
        ? {
            id: currentApproval.id,
            grantedAt: currentApproval.createdAt.toISOString(),
            expiresAt: currentApproval.expiresAt.toISOString()
          }
        : null,
      user: { id: profile.userId, email: profile.email, role: profile.role },
      profile,
      documents: checklist,
      missingRequiredDocuments: warnings.missingRequiredDocuments,
      // What the approve action will refuse on (UAT #25/#30), worded.
      approvalBlockers: waiveCoveredSafetyGate(
        approvalBlockers({ role, profile, checklist, vetting }),
        checklist,
        isVerified(verification, toDateOnly(now)) || attested !== null
      ).map((blocker) => ({
        ...blocker,
        message: describeBlocker(blocker)
      })),
      safety: {
        verified: isVerified(verification, toDateOnly(now)),
        attestableCheck: attested?.name ?? null,
        reasonRequired: openOrder !== null || attested !== null,
        openOrder: openOrder
          ? {
              id: openOrder.id,
              status: openOrder.status,
              items: orderItems.map((item) => ({
                id: item.id,
                name:
                  typeName.get(item.documentTypeId)?.name ??
                  credibledCheckTypeLabel(item.credibledCheckTypeValue),
                isOptional: typeName.get(item.documentTypeId)?.isOptional ?? true,
                notApplicable: item.notApplicableAt !== null
              }))
            }
          : null
      },
      optionalDocumentTypes: checklist
        .filter((entry) => entry.isOptional)
        .map((entry) => ({ id: entry.documentTypeId, name: entry.name })),
      servicesOffered: services,
      servicesNeeded: servicesNeeded.map((need) => ({
        id: need.id,
        name: need.name,
        description: need.description
      })),
      warnings
    };
  });

export const rejectAdminApprovalRequestRouteProgram = (
  c: HonoContext<HonoEnv>,
  headers: Headers,
  id: string
) =>
  Effect.gen(function* () {
    const rawBody = yield* parseJsonBody(c, approvalRequestJsonError);
    const input = yield* validateApprovalRequestRejectInput(rawBody);
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { approvalRequest: ['review'] })(
      authenticated
    );
    yield* requireApprovalRequestId(id);
    const repo = yield* ApprovalRequestRepo;
    const request = yield* repo.reject(id, userAndSession.user.id, input.reason);

    yield* sendMailBestEffort(
      'approval-request rejected',
      Effect.gen(function* () {
        const userRepo = yield* UserRepo;
        const mailer = yield* Mailer;
        const applicant = yield* userRepo.findById(request.userId);
        const locale = yield* userMailLocale(request.userId);
        yield* mailer.sendApprovalRequestRejected({
          email: applicant.email,
          name: applicant.name || null,
          role: roleOrProvider(applicant.role),
          reason: input.reason,
          locale
        });
      })
    );
    yield* publishNotificationBestEffort(request.userId, {
      type: 'approval.decided',
      payload: {
        approvalRequestId: request.id,
        status: 'rejected',
        reason: input.reason,
        expiresAt: null
      }
    });

    return toRequestResponse(request);
  });

export const updateGeneralRemarksRouteProgram = (
  c: HonoContext<HonoEnv>,
  headers: Headers,
  id: string
) =>
  Effect.gen(function* () {
    const input = yield* validateGeneralRemarksInput(
      yield* parseJsonBody(c, approvalRequestJsonError)
    );
    const authenticated = yield* authenticate(headers);
    const userAndSession = yield* requirePermissions(headers, { approvalRequest: ['review'] })(
      authenticated
    );
    yield* requireApprovalRequestId(id);
    const repo = yield* ApprovalRequestRepo;
    const request = yield* repo.updateGeneralRemarks(
      id,
      input.generalRemarks.length > 0 ? input.generalRemarks : null,
      userAndSession.user.id
    );
    return toRequestResponse(request);
  });

export type ApprovalRequestsRouteError =
  | Effect.Effect.Error<ReturnType<typeof createApprovalRequestRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof listAdminApprovalRequestsRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof getAdminApprovalRequestRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof rejectAdminApprovalRequestRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof updateGeneralRemarksRouteProgram>>;

const repoErrorResponse = (c: HonoContext<HonoEnv>, error: SqlError | DBNotFoundError) => {
  switch (error._tag) {
    case 'DBNotFoundError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_REQUEST_NOT_FOUND' as const,
            message: 'Approval request was not found.'
          }
        },
        404
      );
    case 'SqlError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_REQUEST_REPO_ERROR' as const,
            message: 'Unable to process approval request.'
          }
        },
        500
      );
    default:
      return handleNever(c, error);
  }
};

const approvalRequestsErrorToResponse = (
  c: HonoContext<HonoEnv>,
  error: ApprovalRequestsRouteError
) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'ApprovalRequestValidationError':
      return c.json(
        { error: { code: 'INVALID_APPROVAL_REQUEST' as const, message: error.message } },
        400
      );
    case 'ApprovalRequestAlreadySubmittedError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_REQUEST_ALREADY_SUBMITTED' as const,
            message: 'An approval request is already pending review.'
          }
        },
        409
      );
    case 'ApprovalRequestIncompleteError':
      return c.json(
        {
          error: {
            code: 'APPROVAL_REQUEST_INCOMPLETE' as const,
            message: `Before you submit: ${error.blockers.map(describeBlocker).join('; ')}.`,
            blockers: error.blockers
          }
        },
        422
      );
    case 'DBNotFoundError':
    case 'SqlError':
      return repoErrorResponse(c, error);
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <T>(
  c: HonoContext<HonoEnv>,
  exit: Exit.Exit<T, ApprovalRequestsRouteError>
) =>
  Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) {
        return approvalRequestsErrorToResponse(c, failure.value);
      }

      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });

export async function createApprovalRequestHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(createApprovalRequestRouteProgram(headers));
  return exitToResponse(c, exit);
}

export async function listAdminApprovalRequestsHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const exit = await runtime.runPromiseExit(listAdminApprovalRequestsRouteProgram(headers));
  return exitToResponse(c, exit);
}

export async function getAdminApprovalRequestHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(getAdminApprovalRequestRouteProgram(headers, id));
  return exitToResponse(c, exit);
}

export async function rejectAdminApprovalRequestHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const headers = c.req.raw.headers;
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(rejectAdminApprovalRequestRouteProgram(c, headers, id));
  return exitToResponse(c, exit);
}

export async function updateGeneralRemarksHandler(c: HonoContext<HonoEnv>) {
  const runtime = c.get('runtime');
  const id = c.req.param('id') ?? '';
  const exit = await runtime.runPromiseExit(
    updateGeneralRemarksRouteProgram(c, c.req.raw.headers, id)
  );
  return exitToResponse(c, exit);
}

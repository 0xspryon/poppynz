import type { SqlError } from '@effect/sql/SqlError';
import {
  ApprovalRepo,
  ReferralRepo,
  UserProfileRepo,
  UserRepo,
  VouchRepo,
  type UndeliveredVouchRequest,
  type VouchWithVoucher
} from '@repo/db';
import { publishNotificationBestEffort } from '@repo/notify';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import { presignProfileImageUrl } from '@/api/lib/profile-image';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions,
  type UserAndSession
} from '@/api/lib/effect-auth';
import {
  RECOMMENDED_VOUCHES,
  VOUCH_MAX_OPEN_REQUESTS,
  VOUCH_MAX_REQUESTS_PER_WINDOW,
  vouchRequestTtlMs,
  vouchRequestWindowMs
} from '@/api/lib/constants';
import { Mailer, sendMailBestEffort } from '@/api/lib/mailer';
import { userMailLocale } from '@/api/lib/mail-locale';
import { parseJsonBody, requestValidationErrorToResponse } from '@/api/lib/schema-validator';
import { isUniqueViolation } from '@/api/lib/sql-errors';
import { resolveUiOrigin } from '@/api/lib/ui-origin';
import {
  applicantVouchStatus,
  canVouch,
  pairBlocksNewRequest,
  presentedVouchStatus,
  summariseVouches,
  vouchCounts,
  voucherVouchStatus
} from '@/api/lib/vouches';
import {
  validateVouchAdminActionInput,
  validateVouchRequestInput,
  validateVouchSubmitInput,
  vouchJsonError,
  type VouchRequestInput,
  type VouchSubmitInput
} from './vouches.validator';

export class VouchRepoError extends Data.TaggedError('VouchRepoError')<{ cause: SqlError }> {}
export class VouchApplicantOnlyError extends Data.TaggedError('VouchApplicantOnlyError')<{}> {}
/** One vague error for unknown email, self, wrong role and ineligible
 * voucher — the form must not become a way to probe who is approved. */
export class VoucherUnavailableError extends Data.TaggedError('VoucherUnavailableError')<{}> {}
export class VouchAlreadyRequestedError extends Data.TaggedError(
  'VouchAlreadyRequestedError'
)<{}> {}
export class VouchNotFoundError extends Data.TaggedError('VouchNotFoundError')<{}> {}
export class VouchStateError extends Data.TaggedError('VouchStateError')<{}> {}
export class VouchLockedError extends Data.TaggedError('VouchLockedError')<{}> {}
export class VouchRateLimitedError extends Data.TaggedError('VouchRateLimitedError')<{}> {}

const repoError = (cause: SqlError) => new VouchRepoError({ cause });

const fullName = (
  person: { firstName: string | null; lastName: string | null },
  fallback: string
) => [person.firstName, person.lastName].filter(Boolean).join(' ') || fallback;

const hasLiveApproval = (userId: string) =>
  ApprovalRepo.pipe(
    Effect.flatMap((repo) => repo.findCurrentByUserId(userId)),
    Effect.as(true),
    Effect.catchTags({
      DBNotFoundError: () => Effect.succeed(false),
      SqlError: (cause) => Effect.fail(repoError(cause))
    })
  );

const toApplicantVouch = (vouch: VouchWithVoucher, now: Date) => ({
  id: vouch.id,
  // The name only once the voucher has answered — before that the applicant
  // sees just the email they typed (UAT #36: no name lookup before sending).
  voucherName:
    applicantVouchStatus(vouch, now) === 'pending'
      ? null
      : fullName(vouch.voucher, vouch.voucher.name),
  voucherEmail: vouch.voucher.email,
  relationship: vouch.relationship,
  status: applicantVouchStatus(vouch, now),
  requestedAt: vouch.createdAt.toISOString()
});

/** An undelivered request (R11) reads exactly like a delivered one nobody
 * has answered yet: pending until it expires, no name. */
const toApplicantUndeliveredVouch = (request: UndeliveredVouchRequest, now: Date) => ({
  id: request.id,
  voucherName: null,
  voucherEmail: request.voucherEmail,
  relationship: request.relationship,
  status: (request.expiresAt <= now ? 'expired' : 'pending') as ReturnType<
    typeof applicantVouchStatus
  >,
  requestedAt: request.createdAt.toISOString()
});

/** The admin's full view of one vouch — answers included. Used by the
 * approval-request detail; never returned from an applicant route. */
export const toAdminVouch = (vouch: VouchWithVoucher, now: Date) => ({
  id: vouch.id,
  voucher: {
    userId: vouch.voucherUserId,
    name: fullName(vouch.voucher, vouch.voucher.name),
    email: vouch.voucher.email,
    role: vouch.voucherRole,
    inGoodStanding: canVouch(vouch.voucher, now)
  },
  relationship: vouch.relationship,
  status: presentedVouchStatus(vouch, now),
  counts: vouchCounts(vouch, now),
  answers: vouch.answers,
  attestedAt: vouch.attestedAt?.toISOString() ?? null,
  requestedAt: vouch.createdAt.toISOString(),
  decidedAt: vouch.decidedAt?.toISOString() ?? null,
  adminReason: vouch.adminReason
});

const loadVoucherOwned = (vouchId: string, voucherUserId: string) =>
  VouchRepo.pipe(
    Effect.flatMap((repo) => repo.findById(vouchId)),
    Effect.catchTags({
      DBNotFoundError: () => Effect.fail(new VouchNotFoundError()),
      SqlError: (cause) => Effect.fail(repoError(cause))
    }),
    Effect.flatMap((vouch) =>
      vouch.voucherUserId === voucherUserId
        ? Effect.succeed(vouch)
        : Effect.fail(new VouchNotFoundError())
    )
  );

export const requestVouchProgram = (
  userAndSession: UserAndSession,
  input: VouchRequestInput,
  context: { uiOrigin: string }
) =>
  Effect.gen(function* () {
    const applicant = userAndSession.user;
    if (applicant.role !== 'service-provider') {
      return yield* Effect.fail(new VouchApplicantOnlyError());
    }
    // Both sides lowercased: input.email is already normalized by the
    // validator, but the applicant's own stored email may not be.
    if (input.email === applicant.email.toLowerCase()) {
      return yield* Effect.fail(new VoucherUnavailableError());
    }

    // Checked before the voucher lookup so the limit also throttles anyone
    // walking the form through a list of emails.
    const vouchRepo = yield* VouchRepo;
    const recent = yield* vouchRepo
      .countRecentByApplicant(applicant.id, new Date(Date.now() - vouchRequestWindowMs))
      .pipe(Effect.mapError(repoError));
    if (
      recent.pendingOpen >= VOUCH_MAX_OPEN_REQUESTS ||
      recent.createdSince >= VOUCH_MAX_REQUESTS_PER_WINDOW
    ) {
      return yield* Effect.fail(new VouchRateLimitedError());
    }

    // From here on, an email that can't receive the request is recorded as
    // an undelivered request instead (R11): the applicant's list then shows
    // it exactly as it would a member's, so it can't be used to learn who is
    // on Poppynz. The route still answers with the same vague confirmation.
    return yield* deliverVouchRequest(applicant, input, context).pipe(
      Effect.catchTag('VoucherUnavailableError', (unavailable) =>
        recordUndeliveredRequest(applicant.id, input).pipe(
          Effect.zipRight(Effect.fail(unavailable))
        )
      )
    );
  });

const recordUndeliveredRequest = (applicantUserId: string, input: VouchRequestInput) =>
  Effect.gen(function* () {
    const vouchRepo = yield* VouchRepo;
    const open = yield* vouchRepo
      .findOpenUndelivered(applicantUserId, input.email)
      .pipe(Effect.mapError(repoError));
    if (open) {
      return yield* Effect.fail(new VouchAlreadyRequestedError());
    }
    yield* vouchRepo
      .createUndelivered({
        applicantUserId,
        voucherEmail: input.email,
        relationship: input.relationship,
        expiresAt: new Date(Date.now() + vouchRequestTtlMs)
      })
      .pipe(Effect.mapError(repoError));
  });

const deliverVouchRequest = (
  applicant: Pick<UserAndSession['user'], 'id' | 'email' | 'name'>,
  input: VouchRequestInput,
  context: { uiOrigin: string },
  /** Started by itself from an invite where the voucher offered to vouch. */
  fromInvite = false
) =>
  Effect.gen(function* () {
    const vouchRepo = yield* VouchRepo;
    const userRepo = yield* UserRepo;
    const voucher = yield* userRepo.findByEmail(input.email).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.fail(new VoucherUnavailableError()),
        SqlError: (cause) => Effect.fail(repoError(cause))
      })
    );
    const voucherRole = voucher.role;
    if (
      voucher.id === applicant.id ||
      (voucherRole !== 'family' && voucherRole !== 'service-provider')
    ) {
      return yield* Effect.fail(new VoucherUnavailableError());
    }
    const now = new Date();
    const standing = {
      banned: voucher.banned,
      banExpires: voucher.banExpires,
      emailVerified: voucher.emailVerified,
      hasLiveApproval: yield* hasLiveApproval(voucher.id)
    };
    if (!canVouch(standing, now)) {
      return yield* Effect.fail(new VoucherUnavailableError());
    }

    // A flag/admin revoke, or the voucher's own recent "no", closes the pair —
    // reported with the same vague error so it reveals nothing.
    const history = yield* vouchRepo
      .listByPair(applicant.id, voucher.id)
      .pipe(Effect.mapError(repoError));
    if (pairBlocksNewRequest(history, voucher.id, now)) {
      return yield* Effect.fail(new VoucherUnavailableError());
    }

    const open = yield* vouchRepo
      .findOpenByPair(applicant.id, voucher.id)
      .pipe(Effect.mapError(repoError));
    if (open) {
      return yield* Effect.fail(new VouchAlreadyRequestedError());
    }

    const created = yield* vouchRepo
      .create({
        applicantUserId: applicant.id,
        voucherUserId: voucher.id,
        voucherRole,
        relationship: input.relationship,
        expiresAt: new Date(now.getTime() + vouchRequestTtlMs)
      })
      .pipe(Effect.mapError(repoError));

    const profile = yield* UserProfileRepo.pipe(
      Effect.flatMap((repo) => repo.findByUserId(applicant.id)),
      Effect.catchAll(() => Effect.succeed(null))
    );
    const applicantName = profile ? fullName(profile, applicant.name) : applicant.name;
    const mailer = yield* Mailer;
    // Written in the voucher's language, not the applicant's.
    const voucherLocale = yield* userMailLocale(voucher.id);
    yield* sendMailBestEffort(
      'vouch request',
      mailer.sendVouchRequest({
        email: voucher.email,
        applicantName,
        relationship: input.relationship,
        fromInvite,
        link: new URL(
          voucherRole === 'family' ? '/family/vouches' : '/service-provider/vouches',
          context.uiOrigin
        ).toString(),
        locale: voucherLocale
      })
    );
    yield* publishNotificationBestEffort(voucher.id, {
      type: 'vouch.requested',
      payload: { vouchId: created.id, applicantName }
    });

    return toApplicantVouch(
      {
        ...created,
        voucher: {
          name: voucher.name,
          email: voucher.email,
          firstName: null,
          lastName: null,
          ...standing
        }
      },
      now
    );
  });

/**
 * Starts the vouch requests that inviters offered when they invited this
 * helper (referrals with a vouch offer). Runs once, right after sign-up.
 * An offer the inviter can't act on yet (not approved, say) is kept as an
 * undelivered request, like one the helper asked for by hand, so it shows on
 * the helper's vouch list instead of vanishing. One already open is left as
 * it is. Returns how many requests reached their inviter.
 */
export const startOfferedVouchesProgram = (
  applicant: { id: string; email: string; name: string; role: string | null },
  context: { uiOrigin: string }
) =>
  Effect.gen(function* () {
    if (applicant.role !== 'service-provider') return 0;
    const offers = yield* ReferralRepo.pipe(
      Effect.flatMap((repo) => repo.listVouchOffersFor(applicant.id)),
      Effect.mapError(repoError)
    );
    const userRepo = yield* UserRepo;
    let started = 0;
    for (const offer of offers) {
      const inviter = yield* userRepo.findById(offer.referrerUserId).pipe(
        Effect.map((user) => user as { email: string } | null),
        Effect.catchTags({
          DBNotFoundError: () => Effect.succeed(null),
          SqlError: (cause) => Effect.fail(repoError(cause))
        })
      );
      if (!inviter || !offer.vouchRelationship) continue;
      const request = {
        email: inviter.email.toLowerCase(),
        relationship: offer.vouchRelationship
      };
      started += yield* deliverVouchRequest(applicant, request, context, true).pipe(
        Effect.as(1),
        Effect.catchTag('VoucherUnavailableError', () =>
          recordUndeliveredRequest(applicant.id, request).pipe(Effect.as(0))
        ),
        Effect.catchTag('VouchAlreadyRequestedError', () => Effect.succeed(0))
      );
    }
    return started;
  });

export const listMyVouchesProgram = (userAndSession: UserAndSession) =>
  Effect.gen(function* () {
    const vouchRepo = yield* VouchRepo;
    const [vouches, undelivered] = yield* Effect.all([
      vouchRepo.listForApplicants([userAndSession.user.id]),
      vouchRepo.listUndeliveredForApplicant(userAndSession.user.id)
    ]).pipe(Effect.mapError(repoError));
    const now = new Date();
    // Newest first across both kinds, as the delivered list already is.
    const listed = [
      ...vouches.map((vouch) => toApplicantVouch(vouch, now)),
      ...undelivered.map((request) => toApplicantUndeliveredVouch(request, now))
    ].sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
    return {
      vouches: listed,
      counting: summariseVouches(vouches, now).counting,
      recommended: RECOMMENDED_VOUCHES
    };
  });

export const listVouchRequestsProgram = (userAndSession: UserAndSession) =>
  Effect.gen(function* () {
    const vouchRepo = yield* VouchRepo;
    const requests = yield* vouchRepo
      .listForVoucher(userAndSession.user.id)
      .pipe(Effect.mapError(repoError));
    const now = new Date();
    // UAT #35: the stored value is a storage key, not a URL — the browser
    // needs a short-lived signed link. A photo that can't be signed is shown
    // as initials rather than failing the whole list.
    const images = yield* Effect.forEach(
      requests,
      (vouch) =>
        presignProfileImageUrl(vouch.applicant.image).pipe(
          Effect.catchTag('ProfileImageUrlError', () => Effect.succeed(null))
        ),
      { concurrency: 5 }
    );
    return {
      requests: requests.map((vouch, index) => {
        const status = voucherVouchStatus(vouch, now);
        return {
          id: vouch.id,
          applicantName: fullName(vouch.applicant, vouch.applicant.name),
          applicantImage: images[index] ?? null,
          relationship: vouch.relationship,
          status,
          // Mirrors withdrawVouchProgram: once the applicant is approved the
          // vouch is locked (VOUCH_LOCKED), so the button is not offered.
          canWithdraw: status === 'accepted' && !vouch.applicantHasLiveApproval,
          requestedAt: vouch.createdAt.toISOString(),
          expiresAt: vouch.expiresAt.toISOString()
        };
      })
    };
  });

const notifyApplicant = (applicantUserId: string) =>
  publishNotificationBestEffort(applicantUserId, { type: 'vouch.updated', payload: {} });

export const submitVouchProgram = (
  userAndSession: UserAndSession,
  vouchId: string,
  input: VouchSubmitInput
) =>
  Effect.gen(function* () {
    const vouch = yield* loadVoucherOwned(vouchId, userAndSession.user.id);
    const now = new Date();
    const updated = yield* VouchRepo.pipe(
      Effect.flatMap((repo) =>
        repo.transition({
          id: vouch.id,
          from: ['pending'],
          notExpired: true,
          voucherUserId: userAndSession.user.id,
          set: {
            status: 'accepted',
            answers: {
              howKnow: input.howKnow,
              howLong: input.howLong,
              wouldTrust: input.wouldTrust,
              hasConcerns: input.hasConcerns,
              concernsDetail: input.concernsDetail ?? null,
              wouldHire: input.wouldHire,
              anythingElse: input.anythingElse ?? null
            },
            attestedAt: now,
            decidedAt: now
          }
        })
      ),
      // Two pending requests to the same voucher accepted at once: the
      // one-accepted-per-pair index rejects the loser — a state conflict, not a 500.
      Effect.mapError((cause) =>
        isUniqueViolation(cause) ? new VouchStateError() : repoError(cause)
      )
    );
    if (!updated) {
      return yield* Effect.fail(new VouchStateError());
    }
    yield* notifyApplicant(vouch.applicantUserId);
    return { id: updated.id, status: 'accepted' as const };
  });

export const declineVouchProgram = (userAndSession: UserAndSession, vouchId: string) =>
  Effect.gen(function* () {
    const vouch = yield* loadVoucherOwned(vouchId, userAndSession.user.id);
    const updated = yield* VouchRepo.pipe(
      Effect.flatMap((repo) =>
        repo.transition({
          id: vouch.id,
          from: ['pending'],
          notExpired: true,
          voucherUserId: userAndSession.user.id,
          set: { status: 'declined', decidedAt: new Date() }
        })
      ),
      Effect.mapError(repoError)
    );
    if (!updated) {
      return yield* Effect.fail(new VouchStateError());
    }
    yield* notifyApplicant(vouch.applicantUserId);
    return { id: updated.id, status: 'declined' as const };
  });

export const withdrawVouchProgram = (userAndSession: UserAndSession, vouchId: string) =>
  Effect.gen(function* () {
    const vouch = yield* loadVoucherOwned(vouchId, userAndSession.user.id);
    if (vouch.status !== 'accepted') {
      return yield* Effect.fail(new VouchStateError());
    }
    // Once the applicant is approved the endorsement is part of that decision;
    // changing it is a conversation with Poppynz, not a button.
    if (yield* hasLiveApproval(vouch.applicantUserId)) {
      return yield* Effect.fail(new VouchLockedError());
    }
    const updated = yield* VouchRepo.pipe(
      Effect.flatMap((repo) =>
        repo.transition({
          id: vouch.id,
          from: ['accepted'],
          voucherUserId: userAndSession.user.id,
          set: { status: 'revoked', revokedBy: userAndSession.user.id, decidedAt: new Date() }
        })
      ),
      Effect.mapError(repoError)
    );
    if (!updated) {
      return yield* Effect.fail(new VouchStateError());
    }
    yield* notifyApplicant(vouch.applicantUserId);
    return { id: updated.id, status: 'revoked' as const };
  });

export const adminVouchActionProgram = (
  adminUserId: string,
  vouchId: string,
  action: 'flagged' | 'revoked',
  reason: string
) =>
  Effect.gen(function* () {
    const vouchRepo = yield* VouchRepo;
    // Load first so a vouch that doesn't exist is a 404, and only one that
    // exists but already reached a terminal state is a 409.
    const vouch = yield* vouchRepo.findById(vouchId).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.fail(new VouchNotFoundError()),
        SqlError: (cause) => Effect.fail(repoError(cause))
      })
    );
    const updated = yield* vouchRepo
      .transition({
        id: vouch.id,
        from: ['pending', 'accepted'],
        set: {
          status: action,
          revokedBy: adminUserId,
          adminReason: reason,
          decidedAt: new Date()
        }
      })
      .pipe(Effect.mapError(repoError));
    if (!updated) {
      return yield* Effect.fail(new VouchStateError());
    }
    yield* notifyApplicant(updated.applicantUserId);
    return { id: updated.id, status: action };
  });

// ---------------------------------------------------------------------------
// Route programs

const authed = (headers: Headers, permission: 'read' | 'write' | 'review') =>
  authenticate(headers).pipe(
    Effect.flatMap((authenticated) =>
      requirePermissions(headers, { vouch: [permission] })(authenticated)
    )
  );

const isUuid = Schema.is(Schema.UUID);

/** A malformed id can't name a vouch: 404 without asking the database. */
const vouchIdParam = (c: HonoContext<HonoEnv>) => {
  const id = c.req.param('id') ?? '';
  return isUuid(id) ? Effect.succeed(id) : Effect.fail(new VouchNotFoundError());
};

export const listMyVouchesRouteProgram = (headers: Headers) =>
  authed(headers, 'read').pipe(Effect.flatMap(listMyVouchesProgram));

export const requestVouchRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const input = yield* validateVouchRequestInput(yield* parseJsonBody(c, vouchJsonError));
    const userAndSession = yield* authed(headers, 'write');
    // UAT #36: the answer must not reveal whether the email belongs to a
    // member — no name, and the same confirmation whether a request was
    // created, the address is unknown or ineligible, or one is already open.
    // The request shows up in the applicant's list either way (undelivered
    // when the email can't vouch), without the voucher's name until they
    // respond.
    yield* requestVouchProgram(userAndSession, input, {
      uiOrigin: resolveUiOrigin(headers)
    }).pipe(
      Effect.catchTags({
        VoucherUnavailableError: () => Effect.void,
        VouchAlreadyRequestedError: () => Effect.void
      })
    );
    return {
      sent: true as const,
      message:
        'If that email belongs to an approved Poppynz member, we have sent them your request.'
    };
  });

export const listVouchRequestsRouteProgram = (headers: Headers) =>
  authed(headers, 'read').pipe(Effect.flatMap(listVouchRequestsProgram));

export const submitVouchRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const input = yield* validateVouchSubmitInput(yield* parseJsonBody(c, vouchJsonError));
    const userAndSession = yield* authed(headers, 'write');
    const vouchId = yield* vouchIdParam(c);
    return yield* submitVouchProgram(userAndSession, vouchId, input);
  });

export const declineVouchRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const userAndSession = yield* authed(headers, 'write');
    const vouchId = yield* vouchIdParam(c);
    return yield* declineVouchProgram(userAndSession, vouchId);
  });

export const withdrawVouchRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const userAndSession = yield* authed(headers, 'write');
    const vouchId = yield* vouchIdParam(c);
    return yield* withdrawVouchProgram(userAndSession, vouchId);
  });

export const adminVouchActionRouteProgram = (
  c: HonoContext<HonoEnv>,
  headers: Headers,
  action: 'flagged' | 'revoked'
) =>
  Effect.gen(function* () {
    const input = yield* validateVouchAdminActionInput(yield* parseJsonBody(c, vouchJsonError));
    const userAndSession = yield* authed(headers, 'review');
    const vouchId = yield* vouchIdParam(c);
    return yield* adminVouchActionProgram(userAndSession.user.id, vouchId, action, input.reason);
  });

export type VouchRouteError =
  | Effect.Effect.Error<ReturnType<typeof listMyVouchesRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof requestVouchRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof listVouchRequestsRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof submitVouchRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof declineVouchRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof withdrawVouchRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof adminVouchActionRouteProgram>>;

const vouchErrorToResponse = (c: HonoContext<HonoEnv>, error: VouchRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'VouchRepoError':
      return c.json(
        {
          error: { code: 'VOUCH_LOOKUP_FAILED' as const, message: 'Unable to process the vouch.' }
        },
        500
      );
    case 'VouchApplicantOnlyError':
      return c.json(
        {
          error: {
            code: 'VOUCH_APPLICANT_ONLY' as const,
            message: 'Only helpers can ask for vouches.'
          }
        },
        403
      );
    case 'VouchNotFoundError':
      return c.json(
        {
          error: { code: 'VOUCH_NOT_FOUND' as const, message: 'This vouch request was not found.' }
        },
        404
      );
    case 'VouchStateError':
      return c.json(
        {
          error: {
            code: 'VOUCH_STATE_INVALID' as const,
            message: 'This vouch request has already been answered or has expired.'
          }
        },
        409
      );
    case 'VouchLockedError':
      return c.json(
        {
          error: {
            code: 'VOUCH_LOCKED' as const,
            message: 'This helper is already approved. Contact Poppynz to change your vouch.'
          }
        },
        409
      );
    case 'VouchRateLimitedError':
      return c.json(
        {
          error: {
            code: 'VOUCH_RATE_LIMITED' as const,
            message:
              "You've sent a lot of vouch requests. Please wait for replies before asking more people."
          }
        },
        429
      );
    default:
      return handleNever(c, error);
  }
};

const exitToResponse = <T>(c: HonoContext<HonoEnv>, exit: Exit.Exit<T, VouchRouteError>) =>
  Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      if (Option.isSome(failure)) return vouchErrorToResponse(c, failure.value);
      return c.json(
        { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
        500
      );
    }
  });

export async function listMyVouchesHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(listMyVouchesRouteProgram(c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function requestVouchHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(requestVouchRouteProgram(c, c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function listVouchRequestsHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(listVouchRequestsRouteProgram(c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function submitVouchHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(submitVouchRouteProgram(c, c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function declineVouchHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(declineVouchRouteProgram(c, c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function withdrawVouchHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(withdrawVouchRouteProgram(c, c.req.raw.headers));
  return exitToResponse(c, exit);
}

export async function flagVouchHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(adminVouchActionRouteProgram(c, c.req.raw.headers, 'flagged'));
  return exitToResponse(c, exit);
}

export async function revokeVouchHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(adminVouchActionRouteProgram(c, c.req.raw.headers, 'revoked'));
  return exitToResponse(c, exit);
}

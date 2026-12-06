import {
  DBNotFoundError,
  EmptyApplicantInterviewRepoTest,
  EmptyVouchRepoTest,
  makeInMemoryApplicantInterviewRepo,
  makeApprovalRepoTest,
  makeApprovalRequestRepoTest,
  type Approval,
  type ApprovalCreateInput,
  type ApprovalRequest,
  makeKycDocumentRepoTest,
  makeKycDocumentTypeRepoTest,
  makeServiceOfferedRepoTest,
  makeUserProfileRepoTest,
  type KycDocument,
  type KycDocumentType,
  makeSafetyVerificationRepoTest,
  makeSafetyAuditRepoTest,
  makeCheckOrderRepoTest,
  makeUserRepoTest,
  type CheckOrder,
  type SafetyAuditEventInput,
  type SafetyVerificationCreateInput,
  type User
} from '@repo/db';
import { SqlError } from '@effect/sql/SqlError';
import { MailerError, makeMailerTest } from '@/api/lib/mailer';
import { makeFamilySearchQueueTest, makeProviderSearchQueueTest } from '@repo/queue';
import { NoopNotificationHubTest } from '@repo/notify';
import {
  makeFamilySearchOutboxRepoTest,
  makeProviderSearchOutboxRepoTest,
  type ProviderSearchOutbox
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import {
  ApprovalIncompleteError,
  ApprovalRepoError,
  ApprovalRequestMismatchError,
  ApprovalConflictError,
  ApprovalReasonRequiredError,
  ApprovalRequestNotFoundError,
  createApprovalProgram,
  revokeApprovalProgram
} from './approval.handler';
import type { UserAndSession } from '@/api/lib/effect-auth';

const userAndSession: UserAndSession = {
  user: {
    id: 'admin-1',
    name: 'Admin User',
    email: 'admin@example.com',
    emailVerified: true,
    image: null,
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z'),
    isAnonymous: false,
    role: 'admin',
    banned: false,
    banReason: null,
    banExpires: null,
    phoneNumber: null,
    phoneNumberVerified: null
  },
  session: {
    id: 'session-1',
    expiresAt: new Date('2026-06-13T00:00:00.000Z'),
    token: 'session-token',
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z'),
    ipAddress: null,
    userAgent: null,
    userId: 'admin-1',
    impersonatedBy: null,
    activeOrganizationId: null
  }
};

const REQUEST_ID = '0198a3b0-0000-7000-8000-0000000000a1';
const APPROVAL_ID = '0198a3b0-0000-7000-8000-0000000000b1';

const input = {
  userId: 'provider-1',
  approvalRequestId: REQUEST_ID,
  expiresAt: new Date('2027-01-01T00:00:00.000Z')
};

const makeApprovalRequest = (overrides: Partial<ApprovalRequest> = {}): ApprovalRequest => ({
  id: REQUEST_ID,
  userId: 'provider-1',
  status: 'submitted',
  reviewedBy: null,
  reviewedAt: null,
  reason: null,
  generalRemarks: null,
  generalRemarksUpdatedBy: null,
  generalRemarksUpdatedAt: null,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  ...overrides
});

const makeApproval = (
  approvalInput: ApprovalCreateInput,
  overrides: Partial<Approval> = {}
): Approval => ({
  id: APPROVAL_ID,
  userId: approvalInput.userId,
  approvalRequestId: approvalInput.approvalRequestId,
  status: 'approved',
  reason: null,
  approvedBy: approvalInput.approvedBy,
  expiresAt: approvalInput.expiresAt,
  notifiedExpiresInOneMonthAt: null,
  notifiedExpiresInTwoWeeksAt: null,
  notifiedExpiresInOneWeekAt: null,
  notifiedExpiresInTwoDaysAt: null,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  ...overrides
});

const outbox = (userId = 'provider-1'): ProviderSearchOutbox => ({
  id: 'outbox-1',
  userId,
  status: 'pending',
  attempts: 0,
  lastError: null,
  processedAt: null,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z')
});

const getFailure = <E>(exit: Exit.Exit<unknown, E>) => {
  if (!Exit.isFailure(exit)) {
    throw new Error('Expected effect to fail');
  }

  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) {
    throw new Error('Expected typed failure');
  }

  return failure.value;
};

const makeLayer = (
  options: {
    approvalRequest?: ApprovalRequest;
    approvalRequestError?: DBNotFoundError | SqlError;
    createApprovalError?: SqlError;
    markApprovedError?: DBNotFoundError | SqlError;
    onCreateApproval?: (input: ApprovalCreateInput) => void;
    onMarkApproved?: (id: string, reviewedBy: string) => void;
    revokeSucceeds?: boolean;
    sentMails?: Array<{ kind: string; mail: unknown }>;
    mailerFail?: boolean;
    /** The applicant's role, as stored on their account and profile. */
    role?: 'family' | 'service-provider';
    /** The applicant's profile language (default 'en'). */
    language?: string;
    /** Which side's index reconcile was scheduled. */
    reconciled?: Array<{ side: 'family' | 'provider'; userId: string }>;
    /** The applicant's photo; helpers default to having one. */
    image?: string | null;
    /** Required document types for the applicant's role and their documents. */
    documentTypes?: Array<KycDocumentType>;
    documents?: Array<KycDocument>;
    documentsError?: SqlError;
    /** Whether an admin met the helper on a call; helpers default to vetted. */
    interviewed?: boolean;
    /** The live safety verdict; verified unless a test says otherwise. */
    verification?: { status: string; expiresOn: string | null } | null;
    /** The verdict the checklist read before a concurrent approval attested
     * one; later reads see `verification`. */
    verificationBeforeRace?: null;
    /** A Credibled order still open for the applicant. */
    openOrder?: Partial<CheckOrder> | null;
    createdVerifications?: Array<SafetyVerificationCreateInput>;
    audited?: Array<SafetyAuditEventInput>;
  } = {}
) =>
  Layer.mergeAll(
    NoopNotificationHubTest,
    makeSafetyAuditRepoTest(options.audited),
    makeCheckOrderRepoTest({
      findOpen: () =>
        Effect.succeed(
          options.openOrder
            ? ({ id: 'order-1', status: 'in_progress', ...options.openOrder } as CheckOrder)
            : null
        )
    }),
    EmptyVouchRepoTest,
    (options.interviewed ?? true)
      ? makeInMemoryApplicantInterviewRepo([
          {
            id: 'interview-1',
            applicantUserId: 'provider-1',
            confirmedByUserId: 'admin-1',
            note: null,
            createdAt: new Date('2026-06-12T00:00:00.000Z'),
            deletedAt: null,
            deletedByUserId: null
          }
        ]).layer
      : EmptyApplicantInterviewRepoTest,
    makeKycDocumentTypeRepoTest({
      listActive: () => Effect.succeed(options.documentTypes ?? []),
      findActiveById: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'kycDocumentType', value: id })),
      create: () => Effect.die('not used'),
      update: () => Effect.die('not used'),
      softDelete: () => Effect.die('not used')
    }),
    makeKycDocumentRepoTest({
      findByIdWithType: () => Effect.die('not used'),
      findByUserId: () =>
        options.documentsError
          ? Effect.fail(options.documentsError)
          : Effect.succeed(options.documents ?? []),
      findByUserIdWithTypes: () => Effect.succeed([]),
      submit: () => Effect.die('not used'),
      updateExpiryDate: () => Effect.die('not used'),
      approveSubmittedByUserId: () => Effect.succeed([])
    }),
    // Safety verification now gates the bookable actions; these suites assert
    // other behaviour, so the applicant is verified unless a test says so.
    makeSafetyVerificationRepoTest({
      findLive: ((reads = { count: 0 }) => () =>
        Effect.succeed(
          (options.verificationBeforeRace === null && reads.count++ === 0
            ? null
            : options.verification === undefined
              ? { id: 'sv-1', status: 'verified', expiresOn: '2099-01-01' }
              : options.verification === null
                ? null
                : { id: 'sv-1', ...options.verification }) as never
        ))(),
      findById: () => Effect.fail(new DBNotFoundError({ entity: 'safetyVerification', value: '' })),
      listByUser: () => Effect.succeed([]),
      listForReview: () => Effect.succeed([]),
      create: (created) =>
        Effect.sync(() => {
          options.createdVerifications?.push(created);
          return { id: 'sv-new', ...created } as never;
        }),
      update: () => Effect.fail(new DBNotFoundError({ entity: 'x', value: '' })),
      listExpiringForNotification: () => Effect.succeed([]),
      markExpiryNotified: () =>
        Effect.fail(new DBNotFoundError({ entity: 'safetyVerification', value: '' })),
      listLapsed: () => Effect.succeed([])
    }),
    makeApprovalRepoTest({
      // The transactional grant, observed through the same hooks the separate
      // writes used: request marked, verdict attested, audit, approval.
      grant: ({ approval: approvalInput, attestation, audit }) => {
        if (options.markApprovedError) return Effect.fail(options.markApprovedError);
        if (options.createApprovalError) return Effect.fail(options.createApprovalError);
        options.onMarkApproved?.(approvalInput.approvalRequestId, approvalInput.approvedBy);
        if (attestation) options.createdVerifications?.push(attestation);
        options.audited?.push(...audit);
        options.onCreateApproval?.(approvalInput);
        return Effect.succeed(makeApproval(approvalInput));
      },
      create: (approvalInput) => {
        options.onCreateApproval?.(approvalInput);
        return options.createApprovalError
          ? Effect.fail(options.createApprovalError)
          : Effect.succeed(makeApproval(approvalInput));
      },
      findCurrentByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'approval', value: userId })),
      listByUserId: () => Effect.succeed([]),
      revoke: (id, reason) =>
        options.revokeSucceeds
          ? Effect.succeed(
              makeApproval(
                {
                  userId: 'provider-1',
                  approvalRequestId: REQUEST_ID,
                  status: 'rejected',
                  approvedBy: 'admin-1',
                  expiresAt: input.expiresAt
                },
                { id, status: 'rejected', reason }
              )
            )
          : Effect.fail(new DBNotFoundError({ entity: 'approval', value: id }))
    }),
    makeUserRepoTest({
      findById: (id) =>
        Effect.succeed({
          id,
          name: 'Provider User',
          email: 'provider@example.com',
          emailVerified: true,
          image: null,
          createdAt: new Date('2026-06-12T00:00:00.000Z'),
          updatedAt: new Date('2026-06-12T00:00:00.000Z'),
          isAnonymous: false,
          role: options.role ?? 'service-provider',
          banned: false,
          banReason: null,
          banExpires: null,
          phoneNumber: null,
          phoneNumberVerified: null
        } as User),
      findByEmail: (email) => Effect.fail(new DBNotFoundError({ entity: 'user', value: email }))
    }),
    makeMailerTest({
      sendApprovalGranted: (mail) => {
        options.sentMails?.push({ kind: 'granted', mail });
        return options.mailerFail ? Effect.fail(new MailerError({ cause: 'boom' })) : Effect.void;
      },
      sendApprovalRevoked: (mail) => {
        options.sentMails?.push({ kind: 'revoked', mail });
        return options.mailerFail ? Effect.fail(new MailerError({ cause: 'boom' })) : Effect.void;
      }
    }),
    makeApprovalRequestRepoTest({
      createSubmitted: (userId) => Effect.succeed(makeApprovalRequest({ userId })),
      list: () => Effect.succeed([]),
      listWithApplicant: () => Effect.succeed([]),
      countByStatus: () => Effect.succeed({ submitted: 0, approved: 0, rejected: 0 }),
      listByUserId: () => Effect.succeed([]),
      findById: (id) => {
        if (options.approvalRequestError) return Effect.fail(options.approvalRequestError);
        return id === REQUEST_ID
          ? Effect.succeed(options.approvalRequest ?? makeApprovalRequest())
          : Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: id }));
      },
      findSubmittedByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: userId })),
      findLatestByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: userId })),
      markApproved: (id, reviewedBy) => {
        options.onMarkApproved?.(id, reviewedBy);
        return options.markApprovedError
          ? Effect.fail(options.markApprovedError)
          : Effect.succeed(makeApprovalRequest({ id, reviewedBy, status: 'approved' }));
      },
      reject: (id, reviewedBy, reason) =>
        Effect.succeed(makeApprovalRequest({ id, reviewedBy, reason, status: 'rejected' })),
      updateGeneralRemarks: () => Effect.die('not used')
    }),
    makeUserProfileRepoTest({
      create: (input) =>
        Effect.succeed({ userId: input.userId, language: input.language } as never),
      findByUserId: (userId) =>
        Effect.succeed({
          userId,
          email: 'provider@example.com',
          role: options.role ?? 'service-provider',
          language: options.language ?? 'en',
          firstName: 'Provider',
          lastName: 'User',
          gender: null,
          phoneNumber: null,
          dateOfBirth: null,
          address: '123 Main Street',
          city: 'Toronto',
          postalCode: 'M5H 1A1',
          country: 'CA',
          stateProvince: 'ON',
          shortBio: null,
          googlePlaceId: 'place-1',
          latitude: 43.6532,
          longitude: -79.3832,
          image:
            options.image === undefined
              ? 'users/provider-1/public/profile-pictures/me.jpg'
              : options.image
        }),
      updateByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: userId })),
      updateLocationByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: userId }))
    }),
    makeServiceOfferedRepoTest({
      listByUserId: (userId) =>
        Effect.succeed(
          options.role === 'family'
            ? []
            : [
                {
                  id: 'service-1',
                  userId,
                  name: 'Childcare',
                  description: null,
                  hourlyRateCents: 2500,
                  currency: 'CAD',
                  catalogueServiceId: null,
                  reviewStatus: 'approved' as const,
                  reviewedBy: null,
                  reviewedAt: null,
                  reviewReason: null,
                  deletedAt: null,
                  createdAt: new Date('2026-06-12T00:00:00.000Z'),
                  updatedAt: new Date('2026-06-12T00:00:00.000Z')
                }
              ]
        ),
      findByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceOffered', value: id })),
      create: () => Effect.fail(new SqlError({ message: 'not used' })),
      updateByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceOffered', value: id })),
      softDeleteByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceOffered', value: id }))
    }),
    makeProviderSearchQueueTest({
      enqueueReconcile: ({ userId }) => {
        options.reconciled?.push({ side: 'provider', userId });
        return Effect.succeed({ id: 'job-1', name: 'reconcile-provider' });
      },
      enqueueReindex: () => Effect.succeed({ id: 'job-3', name: 'reindex-all-providers' })
    }),
    makeFamilySearchQueueTest({
      enqueueReconcile: ({ userId }) => {
        options.reconciled?.push({ side: 'family', userId });
        return Effect.succeed({ id: 'job-2', name: 'reconcile-family' });
      },
      enqueueReindex: () => Effect.succeed({ id: 'job-4', name: 'reindex-all-families' })
    }),
    makeFamilySearchOutboxRepoTest({
      createPending: (userId) => Effect.succeed(outbox(userId) as never),
      listUnresolved: () => Effect.succeed([]),
      markProcessing: (id) => Effect.succeed(outbox(id) as never),
      markProcessed: (id) => Effect.succeed(outbox(id) as never),
      markFailed: (id) => Effect.succeed(outbox(id) as never),
      markSupersededBefore: () => Effect.succeed(0)
    }),
    makeProviderSearchOutboxRepoTest({
      createPending: (userId) => Effect.succeed(outbox(userId)),
      listUnresolved: () => Effect.succeed([]),
      markProcessing: (id) => Effect.succeed(outbox(id)),
      markProcessed: (id) => Effect.succeed(outbox(id)),
      markFailed: (id) => Effect.succeed(outbox(id)),
      markSupersededBefore: () => Effect.succeed(0)
    })
  );

describe('createApprovalProgram', () => {
  it('creates an approval and marks the request approved', async () => {
    const createdApprovals: Array<ApprovalCreateInput> = [];
    const markedApproved: Array<{ id: string; reviewedBy: string }> = [];

    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({
            onCreateApproval: (approvalInput) => createdApprovals.push(approvalInput),
            onMarkApproved: (id, reviewedBy) => markedApproved.push({ id, reviewedBy })
          })
        )
      )
    );

    expect(result).toEqual({
      id: APPROVAL_ID,
      userId: 'provider-1',
      approvalRequestId: REQUEST_ID,
      approvedBy: 'admin-1',
      expiresAt: '2027-01-01T00:00:00.000Z'
    });
    expect(createdApprovals).toEqual([
      {
        userId: 'provider-1',
        approvalRequestId: REQUEST_ID,
        status: 'approved',
        approvedBy: 'admin-1',
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      }
    ]);
    expect(markedApproved).toEqual([{ id: REQUEST_ID, reviewedBy: 'admin-1' }]);
  });

  it('re-indexes the helper side when a provider is approved', async () => {
    const reconciled: Array<{ side: 'family' | 'provider'; userId: string }> = [];
    await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(Effect.provide(makeLayer({ reconciled })))
    );
    expect(reconciled).toEqual([{ side: 'provider', userId: 'provider-1' }]);
  });

  it('approves a family on documents and verification alone, and re-indexes the family side', async () => {
    const reconciled: Array<{ side: 'family' | 'provider'; userId: string }> = [];
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    // No services, and the family fixture has a location only incidentally —
    // neither is a condition for a family.
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ role: 'family', reconciled, sentMails }))
      )
    );

    expect(result.id).toBe(APPROVAL_ID);
    expect(reconciled).toEqual([{ side: 'family', userId: 'provider-1' }]);
    expect(sentMails[0]?.mail).toMatchObject({ role: 'family' });
  });

  it('sends an approval granted mail to the provider', async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(Effect.provide(makeLayer({ sentMails })))
    );

    expect(sentMails).toEqual([
      {
        kind: 'granted',
        mail: {
          email: 'provider@example.com',
          name: 'Provider',
          role: 'service-provider',
          expiresAt: new Date('2027-01-01T00:00:00.000Z'),
          locale: 'en'
        }
      }
    ]);
  });

  it("writes the granted mail in the applicant's profile language", async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ sentMails, language: 'fr' }))
      )
    );

    expect(sentMails[0]?.mail).toMatchObject({ locale: 'fr' });
  });

  it('still creates the approval when the granted mail fails', async () => {
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ mailerFail: true }))
      )
    );

    expect(result.id).toBe(APPROVAL_ID);
  });

  it('translates missing approval request to ApprovalRequestNotFoundError', async () => {
    const exit = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({
            approvalRequestError: new DBNotFoundError({
              entity: 'approvalRequest',
              value: REQUEST_ID
            })
          })
        ),
        Effect.exit
      )
    );

    expect(getFailure(exit)).toBeInstanceOf(ApprovalRequestNotFoundError);
  });

  it('fails when approval request belongs to another user', async () => {
    const exit = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({ approvalRequest: makeApprovalRequest({ userId: 'other-user' }) })
        ),
        Effect.exit
      )
    );

    expect(getFailure(exit)).toBeInstanceOf(ApprovalRequestMismatchError);
  });

  it('translates approval create SQL failures to ApprovalRepoError', async () => {
    const exit = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ createApprovalError: new SqlError({ message: 'db down' }) })),
        Effect.exit
      )
    );

    expect(getFailure(exit)).toBeInstanceOf(ApprovalRepoError);
  });

  it('translates mark-approved not-found failures to ApprovalRequestNotFoundError', async () => {
    const exit = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({
            markApprovedError: new DBNotFoundError({
              entity: 'approvalRequest',
              value: REQUEST_ID
            })
          })
        ),
        Effect.exit
      )
    );

    expect(getFailure(exit)).toBeInstanceOf(ApprovalRequestNotFoundError);
  });
});

describe('createApprovalProgram: incomplete accounts (UAT #25, #27, #30)', () => {
  const govId = (overrides: Partial<KycDocumentType> = {}): KycDocumentType => ({
    id: 'type-id',
    name: 'Government ID',
    appliesToRole: 'service-provider',
    isOptional: false,
    requiresExpiryDate: true,
    credibledCheckTypeValue: null,
    credibledCostCents: null,
    isSafetyGate: false,
    countryCode: null,
    provinceCode: null,
    deletedAt: null,
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z'),
    ...overrides
  });
  const document = (status: KycDocument['status']): KycDocument => ({
    uploadedBy: null,
    id: 'doc-1',
    userId: 'provider-1',
    documentTypeId: 'type-id',
    filename: 'id.jpg',
    fileKey: 'users/provider-1/kyc/id.jpg',
    expiryDate: null,
    issuedOn: null,
    status,
    source: 'upload',
    reason: null,
    reviewedBy: null,
    reviewedAt: null,
    deletedAt: null,
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z')
  });

  it('refuses a helper without the required profile photo', async () => {
    const created: Array<ApprovalCreateInput> = [];
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ image: null, onCreateApproval: (row) => created.push(row) }))
      )
    );
    const failure = getFailure(exit);
    expect(failure).toBeInstanceOf(ApprovalIncompleteError);
    expect(failure).toMatchObject({ blockers: [{ kind: 'photo_missing' }] });
    expect(created).toEqual([]);
  });

  it('refuses a helper nobody has vetted (no vouches, no onboarding call)', async () => {
    const created: Array<ApprovalCreateInput> = [];
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({ interviewed: false, onCreateApproval: (row) => created.push(row) })
        )
      )
    );
    const failure = getFailure(exit);
    expect(failure).toBeInstanceOf(ApprovalIncompleteError);
    expect(failure).toMatchObject({ blockers: [{ kind: 'vetting_incomplete' }] });
    expect(created).toEqual([]);
  });

  it('does not ask a family to be vetted', async () => {
    const created: Array<ApprovalCreateInput> = [];
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({
            role: 'family',
            interviewed: false,
            onCreateApproval: (row) => created.push(row)
          })
        )
      )
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(created).toHaveLength(1);
  });

  it('refuses while a required document is missing, unreviewed or rejected', async () => {
    const cases: Array<[Array<KycDocument>, string]> = [
      [[], 'document_missing'],
      [[document('submitted')], 'document_unreviewed'],
      [[document('rejected')], 'document_rejected']
    ];
    for (const [documents, kind] of cases) {
      const exit = await Effect.runPromiseExit(
        createApprovalProgram(userAndSession, input).pipe(
          Effect.provide(makeLayer({ documentTypes: [govId()], documents }))
        )
      );
      expect(getFailure(exit)).toMatchObject({
        _tag: 'ApprovalIncompleteError',
        blockers: [{ kind, name: 'Government ID' }]
      });
    }
  });

  it('approves once every required document is approved', async () => {
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ documentTypes: [govId()], documents: [document('approved')] }))
      )
    );
    expect(result.id).toBe(APPROVAL_ID);
  });

  it('does not require a photo from a family', async () => {
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ role: 'family', image: null }))
      )
    );
    expect(result.id).toBe(APPROVAL_ID);
  });

  it('translates a checklist lookup failure to ApprovalRepoError', async () => {
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({
            documentTypes: [govId()],
            documentsError: new SqlError({ cause: new Error('boom'), message: 'boom' })
          })
        )
      )
    );
    expect(getFailure(exit)).toBeInstanceOf(ApprovalRepoError);
  });
});

describe('createApprovalProgram: safety gate follows Poppynz requirements, not the Credibled order', () => {
  const type = (id: string, name: string, credibledCheckTypeValue: string | null) =>
    ({
      id,
      name,
      appliesToRole: 'service-provider',
      isOptional: false,
      requiresExpiryDate: false,
      credibledCheckTypeValue,
      credibledCostCents: credibledCheckTypeValue ? 5500 : null,
      isSafetyGate: false,
      countryCode: null,
      provinceCode: null,
      deletedAt: null,
      createdAt: new Date('2026-06-12T00:00:00.000Z'),
      updatedAt: new Date('2026-06-12T00:00:00.000Z')
    }) as KycDocumentType;
  const approved = (documentTypeId: string, expiryDate: Date | null = null) =>
    ({
      uploadedBy: null,
      id: `doc-${documentTypeId}`,
      userId: 'provider-1',
      documentTypeId,
      filename: 'file.pdf',
      fileKey: 'key',
      expiryDate,
      issuedOn: null,
      status: 'approved',
      source: 'upload',
      reason: null,
      reviewedBy: 'admin-1',
      reviewedAt: new Date('2026-11-01T00:00:00.000Z'),
      deletedAt: null,
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
      updatedAt: new Date('2026-11-01T00:00:00.000Z')
    }) as KycDocument;
  // Halina's case: ID and an Enhanced Canadian Criminal Record Check approved,
  // no verdict, and a Credibled order still in progress on an optional item.
  const halina = (extra: Parameters<typeof makeLayer>[0] = {}) =>
    makeLayer({
      documentTypes: [
        type('id-type', 'Government ID', null),
        type(
          'crc-type',
          'Enhanced Canadian Criminal Record Check',
          'request_enhanced_criminal_record_check'
        )
      ],
      documents: [approved('id-type'), approved('crc-type', new Date('2027-10-01T00:00:00.000Z'))],
      verification: null,
      openOrder: { id: 'order-1', status: 'in_progress' },
      ...extra
    });

  it('asks for a reason before approving past an open Credibled order', async () => {
    const created: Array<ApprovalCreateInput> = [];
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(halina({ onCreateApproval: (row) => created.push(row) }))
      )
    );
    expect(getFailure(exit)).toBeInstanceOf(ApprovalReasonRequiredError);
    expect(created).toEqual([]);
  });

  it('approves with a reason, attests the criminal record check and audits both', async () => {
    const verifications: Array<SafetyVerificationCreateInput> = [];
    const audited: Array<SafetyAuditEventInput> = [];
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, {
        ...input,
        reason: 'Lifeguard check is optional'
      }).pipe(Effect.provide(halina({ createdVerifications: verifications, audited })))
    );
    expect(result.id).toBe(APPROVAL_ID);
    expect(verifications).toEqual([
      expect.objectContaining({
        status: 'verified',
        route: 'admin_attested',
        checkOrderId: 'order-1',
        expiresOn: '2027-10-01',
        reviewedBy: 'admin-1',
        decisionReason: 'Lifeguard check is optional'
      })
    ]);
    expect(audited.map((event) => event.action)).toEqual([
      'verdict_attested',
      'approved_with_open_order'
    ]);
    expect(audited[1]).toMatchObject({
      userId: 'provider-1',
      actorUserId: 'admin-1',
      checkOrderId: 'order-1',
      reason: 'Lifeguard check is optional'
    });
  });

  it('needs a reason, but attests nothing, when already verified with an order open', async () => {
    const verifications: Array<SafetyVerificationCreateInput> = [];
    const audited: Array<SafetyAuditEventInput> = [];
    const missing = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(makeLayer({ openOrder: { id: 'order-1' } }))
      )
    );
    expect(getFailure(missing)).toBeInstanceOf(ApprovalReasonRequiredError);

    await Effect.runPromise(
      createApprovalProgram(userAndSession, {
        ...input,
        reason: 'USA check opened by mistake'
      }).pipe(
        Effect.provide(
          makeLayer({ openOrder: { id: 'order-1' }, createdVerifications: verifications, audited })
        )
      )
    );
    expect(verifications).toEqual([]);
    expect(audited.map((event) => event.action)).toEqual(['approved_with_open_order']);
  });

  it('approves without a reason when verified and nothing is open', async () => {
    const audited: Array<SafetyAuditEventInput> = [];
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(Effect.provide(makeLayer({ audited })))
    );
    expect(result.id).toBe(APPROVAL_ID);
    expect(audited).toEqual([]);
  });

  it('still refuses with no verdict and no approved criminal record check', async () => {
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, { ...input, reason: 'please' }).pipe(
        Effect.provide(
          makeLayer({
            documentTypes: [type('id-type', 'Government ID', null)],
            documents: [approved('id-type')],
            verification: null
          })
        )
      )
    );
    expect(getFailure(exit)).toMatchObject({
      _tag: 'ApprovalEligibilityError',
      message: 'Applicant must complete Poppynz safety verification before approval.'
    });
  });

  it('attests even when the safety-gate type is required', async () => {
    // The gate entry only mirrors the verdict and reads "missing" without
    // one; the attestation about to be recorded IS the verdict.
    const verifications: Array<SafetyVerificationCreateInput> = [];
    const gate = { ...type('gate-type', 'Vulnerable Sector Check', null), isSafetyGate: true };
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, { ...input, reason: 'CRC reviewed' }).pipe(
        Effect.provide(
          halina({
            documentTypes: [
              type('id-type', 'Government ID', null),
              type(
                'crc-type',
                'Enhanced Canadian Criminal Record Check',
                'request_enhanced_criminal_record_check'
              ),
              gate
            ],
            createdVerifications: verifications
          })
        )
      )
    );
    expect(result.id).toBe(APPROVAL_ID);
    expect(verifications).toHaveLength(1);
  });

  it('still blocks on a required gate entry when there is nothing to attest', async () => {
    const gate = { ...type('gate-type', 'Vulnerable Sector Check', null), isSafetyGate: true };
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, { ...input, reason: 'x' }).pipe(
        Effect.provide(
          makeLayer({
            documentTypes: [type('id-type', 'Government ID', null), gate],
            documents: [approved('id-type')],
            verification: null
          })
        )
      )
    );
    expect(getFailure(exit)).toMatchObject({ _tag: 'ApprovalIncompleteError' });
  });

  it('lets a verified verdict cover a required gate entry that still reads missing', async () => {
    // A concurrent approval can attest the verdict between this request's
    // checklist read and its verdict read: the gate mirror is stale, the
    // verdict is not. It must not turn into "incomplete".
    const gate = { ...type('gate-type', 'Vulnerable Sector Check', null), isSafetyGate: true };
    const result = await Effect.runPromise(
      createApprovalProgram(userAndSession, input).pipe(
        Effect.provide(
          makeLayer({
            documentTypes: [type('id-type', 'Government ID', null), gate],
            documents: [approved('id-type')],
            verificationBeforeRace: null
          })
        )
      )
    );
    expect(result.id).toBe(APPROVAL_ID);
  });

  it('reports a conflict, and writes nothing, when another approval attested first', async () => {
    const verifications: Array<SafetyVerificationCreateInput> = [];
    const audited: Array<SafetyAuditEventInput> = [];
    const created: Array<ApprovalCreateInput> = [];
    const uniqueViolation = new SqlError({ cause: { code: '23505' } });
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, { ...input, reason: 'CRC reviewed' }).pipe(
        Effect.provide(
          halina({
            createApprovalError: uniqueViolation,
            createdVerifications: verifications,
            audited,
            onCreateApproval: (row) => created.push(row)
          })
        )
      )
    );
    expect(getFailure(exit)).toBeInstanceOf(ApprovalConflictError);
    expect([verifications, audited, created]).toEqual([[], [], []]);
  });

  it('does not attest over a verdict still awaiting review', async () => {
    const verifications: Array<SafetyVerificationCreateInput> = [];
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, { ...input, reason: 'x' }).pipe(
        Effect.provide(
          halina({
            verification: { status: 'review_required', expiresOn: null },
            createdVerifications: verifications
          })
        )
      )
    );
    expect(getFailure(exit)).toMatchObject({ _tag: 'ApprovalEligibilityError' });
    expect(verifications).toEqual([]);
  });
});

describe('revokeApprovalProgram', () => {
  it('sends an approval revoked mail to the provider', async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    const result = await Effect.runPromise(
      revokeApprovalProgram(APPROVAL_ID, 'Expired vulnerable sector check').pipe(
        Effect.provide(makeLayer({ revokeSucceeds: true, sentMails }))
      )
    );

    expect(result.status).toBe('rejected');
    expect(sentMails).toEqual([
      {
        kind: 'revoked',
        mail: {
          email: 'provider@example.com',
          name: 'Provider User',
          role: 'service-provider',
          reason: 'Expired vulnerable sector check',
          locale: 'en'
        }
      }
    ]);
  });

  it("writes the revoked mail in the applicant's profile language", async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      revokeApprovalProgram(APPROVAL_ID, 'Expired vulnerable sector check').pipe(
        Effect.provide(makeLayer({ revokeSucceeds: true, sentMails, language: 'fr' }))
      )
    );

    expect(sentMails[0]?.mail).toMatchObject({ locale: 'fr' });
  });

  it('still revokes the approval when the revoked mail fails', async () => {
    const result = await Effect.runPromise(
      revokeApprovalProgram(APPROVAL_ID, 'Expired vulnerable sector check').pipe(
        Effect.provide(makeLayer({ revokeSucceeds: true, mailerFail: true }))
      )
    );

    expect(result.status).toBe('rejected');
  });
});

describe('approval routes: malformed ids', () => {
  it('answers a non-UUID approvalRequestId with ApprovalRequestNotFoundError before any lookup', async () => {
    // If the repo were asked, this SqlError would surface as ApprovalRepoError (a 500).
    const exit = await Effect.runPromiseExit(
      createApprovalProgram(userAndSession, { ...input, approvalRequestId: 'not-a-uuid' }).pipe(
        Effect.provide(makeLayer({ approvalRequestError: new SqlError({ message: 'cast' }) }))
      )
    );
    expect(getFailure(exit)).toMatchObject({ _tag: 'ApprovalRequestNotFoundError' });
  });

  it('answers a non-UUID approval id on revoke with ApprovalNotFoundError before any write', async () => {
    // revokeSucceeds: the repo would succeed if it were reached.
    const exit = await Effect.runPromiseExit(
      revokeApprovalProgram('not-a-uuid', 'reason').pipe(
        Effect.provide(makeLayer({ revokeSucceeds: true }))
      )
    );
    expect(getFailure(exit)).toMatchObject({ _tag: 'ApprovalNotFoundError' });
  });
});

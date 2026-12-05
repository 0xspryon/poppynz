import { SqlError } from '@effect/sql/SqlError';
import {
  DBNotFoundError,
  dummyVouch,
  makeInMemoryApplicantInterviewRepo,
  makeApprovalRequestRepoTest,
  makeKycDocumentRepoTest,
  makeKycDocumentTypeRepoTest,
  makeServiceOfferedRepoTest,
  makeSafetyVerificationRepoTest,
  makeSessionRepoTest,
  makeUserProfileRepoTest,
  makeUserRepoTest,
  makeVouchRepoTest,
  type ApprovalRequest,
  type KycDocument,
  type KycDocumentType,
  type SafeUserProfile,
  type ServiceOffered,
  type Session,
  type User,
  type UserProfile,
  type VouchWithVoucher,
  EmptyApprovalRepoTest,
  makeCheckOrderRepoTest,
  type CheckOrder,
  type CheckOrderItem,
  makeServiceNeededRepoTest
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import { MailerError, makeMailerTest } from '@/api/lib/mailer';
import {
  createApprovalRequestRouteProgram,
  getAdminApprovalRequestRouteProgram,
  listAdminApprovalRequestsRouteProgram,
  rejectAdminApprovalRequestRouteProgram,
  updateGeneralRemarksRouteProgram
} from './approval-requests.handler';

const user = (overrides: Partial<User> = {}): User => ({
  id: 'provider-1',
  name: 'Provider User',
  email: 'provider@example.com',
  emailVerified: true,
  image: null,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  isAnonymous: false,
  role: 'service-provider',
  banned: false,
  banReason: null,
  banExpires: null,
  phoneNumber: null,
  phoneNumberVerified: null,
  ...overrides
});

const session = (overrides: Partial<Session> = {}): Session => ({
  id: 'session-1',
  expiresAt: new Date('2026-06-13T00:00:00.000Z'),
  token: 'session-token',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  ipAddress: null,
  userAgent: null,
  userId: 'provider-1',
  impersonatedBy: null,
  activeOrganizationId: null,
  ...overrides
});

const REQUEST_ID = '0198a3b0-0000-7000-8000-0000000000a1';

const approvalRequest = (overrides: Partial<ApprovalRequest> = {}): ApprovalRequest => ({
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

const documentType = (overrides: Partial<KycDocumentType> = {}): KycDocumentType => ({
  id: 'document-type-1',
  name: 'Identity document',
  appliesToRole: 'service-provider',
  isOptional: false,
  requiresExpiryDate: true,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  deletedAt: null,
  ...overrides
});

const kycDocument = (overrides: Partial<KycDocument> = {}): KycDocument => ({
  uploadedBy: null,
  issuedOn: null,
  reviewedBy: null,
  reviewedAt: null,
  id: 'kyc-document-1',
  userId: 'provider-1',
  documentTypeId: 'document-type-1',
  filename: 'identity.pdf',
  fileKey: 'users/provider-1/kyc/document-type-1/identity.pdf',
  status: 'submitted',
  source: 'upload',
  reason: null,
  expiryDate: new Date('2027-06-12T00:00:00.000Z'),
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  deletedAt: null,
  ...overrides
});

const serviceOffered = (overrides: Partial<ServiceOffered> = {}): ServiceOffered => ({
  reviewStatus: 'approved',
  reviewedBy: null,
  reviewedAt: null,
  reviewReason: null,
  id: 'service-1',
  userId: 'provider-1',
  name: 'Childcare',
  description: null,
  hourlyRateCents: 2500,
  currency: 'CAD',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  deletedAt: null,
  ...overrides
});

const profile = (overrides: Partial<SafeUserProfile> = {}): SafeUserProfile => ({
  userId: 'provider-1',
  email: 'provider@example.com',
  role: 'service-provider',
  language: 'en',
  firstName: 'Provider',
  lastName: 'User',
  gender: 'female',
  phoneNumber: '555-0101',
  dateOfBirth: '1980-05-21',
  address: '123 Main Street',
  city: 'Toronto',
  postalCode: 'M5H 1A1',
  country: 'Canada',
  stateProvince: 'Ontario',
  shortBio: 'Provider profile',
  googlePlaceId: null,
  latitude: null,
  longitude: null,
  image: 'users/provider-1/public/profile-pictures/me.jpg',
  ...overrides
});

const contextWithJson = (body: unknown) => ({ req: { json: async () => body } }) as any;

/** A vouch that counts toward the recommended total: accepted, no
 * concerns, and a voucher in good standing. */
const acceptedVouchFor = (
  applicantUserId: string,
  voucherUserId: string,
  overrides: Partial<VouchWithVoucher> = {}
): VouchWithVoucher => ({
  ...dummyVouch,
  id: `vouch-${voucherUserId}`,
  applicantUserId,
  voucherUserId,
  status: 'accepted',
  answers: {
    howKnow: 'Neighbour',
    howLong: 'Three years',
    wouldTrust: true,
    hasConcerns: false,
    concernsDetail: null,
    wouldHire: true,
    anythingElse: null
  },
  attestedAt: new Date('2026-06-12T00:00:00.000Z'),
  decidedAt: new Date('2026-06-12T00:00:00.000Z'),
  voucher: {
    name: 'Voucher Person',
    email: 'voucher@example.com',
    firstName: 'Voucher',
    lastName: 'Person',
    banned: false,
    banExpires: null,
    emailVerified: true,
    hasLiveApproval: true
  },
  ...overrides
});

const getFailure = <E>(exit: Exit.Exit<unknown, E>) => {
  if (!Exit.isFailure(exit)) throw new Error('Expected effect to fail');
  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) throw new Error('Expected typed failure');
  return failure.value;
};

const makeLayer = (
  options: {
    user?: User;
    existingSubmitted?: ApprovalRequest | null;
    createSubmittedError?: SqlError;
    hasPermission?: boolean;
    approvalRequests?: Array<ApprovalRequest>;
    profile?: SafeUserProfile;
    documentTypes?: Array<KycDocumentType>;
    documents?: Array<KycDocument>;
    services?: Array<ServiceOffered>;
    onCreateSubmitted?: (userId: string) => void;
    onReject?: (id: string, reviewedBy: string, reason: string) => void;
    /** Family applicants list needs rather than services. */
    needs?: Array<{ id: string; name: string; description: string | null }>;
    sentMails?: Array<{ kind: string; mail: unknown }>;
    mailerFail?: boolean;
    vouches?: Array<VouchWithVoucher>;
    onUpdateRemarks?: (id: string, remarks: string | null, updatedBy: string) => void;
    onCheckPermission?: (permissions: Record<string, Array<string>>) => void;
    /** Called on every approval-request lookup or write by id. */
    onRequestRepoTouch?: () => void;
    /** The live safety verdict; undefined = verified, null = none yet. */
    verification?: null;
    /** The applicant's open Credibled order and the types it covers. */
    openCheckOrder?: { status: CheckOrder['status']; documentTypeIds: Array<string> };
    /** Applicants an admin met on an onboarding call. */
    interviewedUserIds?: Array<string>;
  } = {}
) => {
  const currentUser = options.user ?? user();
  const currentSession = session({ userId: currentUser.id });

  return Layer.mergeAll(
    makeInMemoryApplicantInterviewRepo(
      (options.interviewedUserIds ?? []).map((applicantUserId) => ({
        id: `interview-${applicantUserId}`,
        applicantUserId,
        confirmedByUserId: 'admin-1',
        note: 'Met on Zoom',
        createdAt: new Date('2026-06-12T00:00:00.000Z'),
        deletedAt: null,
        deletedByUserId: null
      }))
    ).layer,
    // Safety verification now gates the bookable actions; these suites assert
    // other behaviour, so the applicant is verified unless a test says so.
    makeSafetyVerificationRepoTest({
      findLive: () =>
        Effect.succeed(
          options.verification === null
            ? null
            : ({ id: 'sv-1', status: 'verified', expiresOn: '2099-01-01' } as never)
        ),
      findById: () => Effect.fail(new DBNotFoundError({ entity: 'safetyVerification', value: '' })),
      listByUser: () => Effect.succeed([]),
      listForReview: () => Effect.succeed([]),
      create: () => Effect.fail(new DBNotFoundError({ entity: 'x', value: '' }) as never),
      update: () => Effect.fail(new DBNotFoundError({ entity: 'x', value: '' })),
      listExpiringForNotification: () => Effect.succeed([]),
      markExpiryNotified: () =>
        Effect.fail(new DBNotFoundError({ entity: 'safetyVerification', value: '' })),
      listLapsed: () => Effect.succeed([])
    }),
    EmptyApprovalRepoTest,
    makeCheckOrderRepoTest({
      findOpen: () =>
        Effect.succeed(
          options.openCheckOrder
            ? ({ id: 'order-1', status: options.openCheckOrder.status } as CheckOrder)
            : null
        ),
      listItems: () =>
        Effect.succeed(
          (options.openCheckOrder?.documentTypeIds ?? []).map(
            (documentTypeId) => ({ id: `item-${documentTypeId}`, documentTypeId }) as CheckOrderItem
          )
        )
    }),
    makeServiceNeededRepoTest({
      listByUserId: () => Effect.succeed((options.needs ?? []) as never),
      findByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceNeeded', value: id })),
      create: () => Effect.fail(new SqlError({ message: 'not used' }) as never),
      updateByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceNeeded', value: id })),
      softDeleteByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceNeeded', value: id }))
    }),
    makeMailerTest({
      sendApprovalRequestSubmitted: (mail) => {
        options.sentMails?.push({ kind: 'submitted', mail });
        return options.mailerFail ? Effect.fail(new MailerError({ cause: 'boom' })) : Effect.void;
      },
      sendAdminApprovalRequestSubmitted: (mail) => {
        options.sentMails?.push({ kind: 'admin-notification', mail });
        return options.mailerFail ? Effect.fail(new MailerError({ cause: 'boom' })) : Effect.void;
      },
      sendApprovalRequestRejected: (mail) => {
        options.sentMails?.push({ kind: 'rejected', mail });
        return options.mailerFail ? Effect.fail(new MailerError({ cause: 'boom' })) : Effect.void;
      }
    }),
    makeApprovalRequestRepoTest({
      createSubmitted: (userId) => {
        options.onCreateSubmitted?.(userId);
        return options.createSubmittedError
          ? Effect.fail(options.createSubmittedError)
          : Effect.succeed(approvalRequest({ id: 'request-created', userId }));
      },
      list: () => Effect.succeed(options.approvalRequests ?? []),
      listWithApplicant: () =>
        Effect.succeed(
          (options.approvalRequests ?? []).map((request) => ({
            ...request,
            applicant: {
              email: 'provider@example.com',
              role: options.user?.role === 'family' ? 'family' : 'service-provider',
              firstName: 'Maria',
              lastName: 'Santos'
            }
          }))
        ),
      countByStatus: () => Effect.succeed({ submitted: 0, approved: 0, rejected: 0 }),
      listByUserId: () => Effect.succeed([]),
      findById: (id) => {
        options.onRequestRepoTouch?.();
        const request = (options.approvalRequests ?? [approvalRequest()]).find(
          (item) => item.id === id
        );
        return request
          ? Effect.succeed(request)
          : Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: id }));
      },
      findSubmittedByUserId: (userId) =>
        options.existingSubmitted === null || options.existingSubmitted === undefined
          ? Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: userId }))
          : Effect.succeed(options.existingSubmitted),
      findLatestByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: userId })),
      markApproved: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: id })),
      reject: (id, reviewedBy, reason) => {
        options.onRequestRepoTouch?.();
        options.onReject?.(id, reviewedBy, reason);
        const request = (options.approvalRequests ?? [approvalRequest()]).find(
          (item) => item.id === id
        );
        return request
          ? Effect.succeed({
              ...request,
              status: 'rejected',
              reviewedBy,
              reviewedAt: new Date('2026-06-13T00:00:00.000Z'),
              reason
            })
          : Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: id }));
      },
      updateGeneralRemarks: (id, remarks, updatedBy) => {
        options.onRequestRepoTouch?.();
        options.onUpdateRemarks?.(id, remarks, updatedBy);
        const request = (options.approvalRequests ?? [approvalRequest()]).find(
          (item) => item.id === id
        );
        return request
          ? Effect.succeed({
              ...request,
              generalRemarks: remarks,
              generalRemarksUpdatedBy: updatedBy,
              generalRemarksUpdatedAt: new Date('2026-06-13T00:00:00.000Z')
            })
          : Effect.fail(new DBNotFoundError({ entity: 'approvalRequest', value: id }));
      }
    }),
    makeVouchRepoTest({
      create: () => Effect.succeed(dummyVouch),
      findById: (id) => Effect.fail(new DBNotFoundError({ entity: 'vouch', value: id })),
      findOpenByPair: () => Effect.succeed(null),
      listByPair: () => Effect.succeed([]),
      countRecentByApplicant: () => Effect.succeed({ pendingOpen: 0, createdSince: 0 }),
      listForApplicants: () => Effect.succeed(options.vouches ?? []),
      listForVoucher: () => Effect.succeed([]),
      transition: () => Effect.succeed(null)
    }),
    makeKycDocumentTypeRepoTest({
      listActive: () => Effect.succeed(options.documentTypes ?? [documentType()]),
      findActiveById: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'kycDocumentType', value: id })),
      create: () => Effect.fail(new SqlError({ message: 'not used' })),
      update: (id) => Effect.fail(new DBNotFoundError({ entity: 'kycDocumentType', value: id })),
      softDelete: (id) => Effect.fail(new DBNotFoundError({ entity: 'kycDocumentType', value: id }))
    }),
    makeKycDocumentRepoTest({
      findByIdWithType: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'kycDocument', value: id })),
      findByUserId: () => Effect.succeed(options.documents ?? [kycDocument()]),
      findByUserIdWithTypes: () => Effect.succeed([]),
      submit: () => Effect.fail(new SqlError({ message: 'not used' })),
      updateExpiryDate: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'kycDocument', value: id })),
      approveSubmittedByUserId: () => Effect.succeed([])
    }),
    makeServiceOfferedRepoTest({
      listByUserId: () => Effect.succeed(options.services ?? [serviceOffered()]),
      create: () => Effect.fail(new SqlError({ message: 'not used' })),
      updateByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceOffered', value: id })),
      softDeleteByIdForUser: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'serviceOffered', value: id }))
    }),
    makeUserProfileRepoTest({
      create: (input: { userId: string; language: string }) =>
        Effect.succeed({
          ...profile(),
          userId: input.userId,
          language: input.language
        } as UserProfile),
      findByUserId: (userId) =>
        userId === (options.profile ?? profile()).userId
          ? Effect.succeed(options.profile ?? profile())
          : Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: userId })),
      updateByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: userId })),
      updateLocationByUserId: (userId) =>
        Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: userId }))
    }),
    makeAuthServiceTest({
      getSession: () =>
        Effect.succeed({ user: { id: currentUser.id }, session: { id: currentSession.id } }),
      userHasPermission: (_headers, permissions) => {
        options.onCheckPermission?.(permissions);
        return Effect.succeed(options.hasPermission ?? true);
      }
    }),
    makeUserRepoTest({
      // Falls back to the default provider so admin-run programs can look up
      // the applicant (e.g. rejection mail delivery).
      findById: (id) =>
        id === currentUser.id
          ? Effect.succeed(currentUser)
          : id === 'provider-1'
            ? Effect.succeed(user())
            : Effect.fail(new DBNotFoundError({ entity: 'user', value: id })),
      findByEmail: () => Effect.succeed(currentUser)
    }),
    makeSessionRepoTest({
      findById: (id) =>
        id === currentSession.id
          ? Effect.succeed(currentSession)
          : Effect.fail(new DBNotFoundError({ entity: 'session', value: id }))
    })
  );
};

describe('createApprovalRequestRouteProgram', () => {
  it('creates a submitted approval request with no warnings when onboarding data is complete', async () => {
    const createdFor: Array<string> = [];

    const result = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ onCreateSubmitted: (userId) => createdFor.push(userId) }))
      )
    );

    expect(result).toEqual({
      id: 'request-created',
      status: 'submitted',
      warnings: {
        missingRequiredDocuments: [],
        missingServicesOffered: false
      }
    });
    expect(createdFor).toEqual(['provider-1']);
  });

  it('refuses to submit while a required document is missing (UAT #12)', async () => {
    const created: Array<string> = [];
    const exit = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({
            documents: [],
            services: [],
            onCreateSubmitted: (userId) => created.push(userId)
          })
        ),
        Effect.exit
      )
    );
    expect(getFailure(exit)).toMatchObject({
      _tag: 'ApprovalRequestIncompleteError',
      blockers: [
        { kind: 'document_missing', documentTypeId: 'document-type-1', name: 'Identity document' }
      ]
    });
    expect(created).toEqual([]);
  });

  it("refuses a helper's submission without the required profile photo", async () => {
    const exit = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ profile: profile({ image: null }) })),
        Effect.exit
      )
    );
    expect(getFailure(exit)).toMatchObject({
      _tag: 'ApprovalRequestIncompleteError',
      blockers: [{ kind: 'photo_missing' }]
    });
  });

  it('still reports the missing-services warning on a complete submission', async () => {
    const result = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ services: [] }))
      )
    );
    expect(result.warnings).toEqual({ missingRequiredDocuments: [], missingServicesOffered: true });
  });

  it('sends a submitted confirmation mail to the provider', async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ sentMails }))
      )
    );

    expect(sentMails).toEqual([
      {
        kind: 'submitted',
        mail: {
          email: 'provider@example.com',
          name: 'Provider User',
          role: 'service-provider',
          locale: 'en'
        }
      },
      {
        kind: 'admin-notification',
        mail: {
          applicantName: 'Provider User',
          applicantEmail: 'provider@example.com',
          role: 'service-provider'
        }
      }
    ]);
  });

  it("writes the confirmation in the applicant's language and keeps the admin mail English", async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ sentMails, profile: profile({ language: 'fr' }) }))
      )
    );

    expect(sentMails[0]).toMatchObject({ kind: 'submitted', mail: { locale: 'fr' } });
    expect(sentMails[1]?.kind).toBe('admin-notification');
    expect(sentMails[1]?.mail).not.toHaveProperty('locale');
  });

  it('judges a family on family documents only, and never on services or a photo', async () => {
    const family = user({
      id: 'family-1',
      role: 'family',
      name: 'Priya K',
      email: 'priya@example.com'
    });
    const familyTypes = [
      documentType(),
      documentType({ id: 'gate-1', name: 'Vulnerable Sector Check', appliesToRole: 'family' })
    ];
    const familyProfile = profile({ userId: 'family-1', role: 'family', image: null });

    // Missing their own required document: refused, naming only that one —
    // the helper's identity document never shows up for a family.
    const exit = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({
            user: family,
            profile: familyProfile,
            documentTypes: familyTypes,
            documents: [],
            services: []
          })
        ),
        Effect.exit
      )
    );
    expect(getFailure(exit)).toMatchObject({
      _tag: 'ApprovalRequestIncompleteError',
      blockers: [{ kind: 'document_missing', documentTypeId: 'gate-1' }]
    });

    const sentMails: Array<{ kind: string; mail: unknown }> = [];
    const result = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({
            user: family,
            profile: familyProfile,
            sentMails,
            documentTypes: familyTypes,
            documents: [kycDocument({ userId: 'family-1', documentTypeId: 'gate-1' })],
            services: []
          })
        )
      )
    );
    expect(result.status).toBe('submitted');
    expect(result.warnings).toEqual({
      missingRequiredDocuments: [],
      missingServicesOffered: false
    });
    expect(sentMails.map((entry) => entry.mail)).toEqual([
      { email: 'priya@example.com', name: 'Priya K', role: 'family', locale: 'en' },
      { applicantName: 'Priya K', applicantEmail: 'priya@example.com', role: 'family' }
    ]);
  });

  it('lets a family submit while its paid Credibled safety check is in progress (R11)', async () => {
    const family = user({ id: 'family-1', role: 'family', email: 'priya@example.com' });
    const gate = documentType({
      id: 'gate-1',
      name: 'Vulnerable Sector Check',
      appliesToRole: 'family',
      isSafetyGate: true
    });
    const base = {
      user: family,
      profile: profile({ userId: 'family-1', role: 'family', image: null }),
      documentTypes: [gate],
      documents: [],
      services: [],
      verification: null
    };
    for (const status of ['paid', 'invited', 'in_progress'] as const) {
      const result = await Effect.runPromise(
        createApprovalRequestRouteProgram(new Headers()).pipe(
          Effect.provide(
            makeLayer({ ...base, openCheckOrder: { status, documentTypeIds: ['gate-1'] } })
          )
        )
      );
      expect(result.status).toBe('submitted');
    }

    // Not yet paid: still the applicant's to do.
    const unpaid = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({ ...base, openCheckOrder: { status: 'draft', documentTypeIds: ['gate-1'] } })
        ),
        Effect.exit
      )
    );
    expect(getFailure(unpaid)).toMatchObject({
      _tag: 'ApprovalRequestIncompleteError',
      blockers: [{ kind: 'document_missing', documentTypeId: 'gate-1' }]
    });
  });

  it('still creates the request when the confirmation mail fails', async () => {
    const result = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ mailerFail: true }))
      )
    );

    expect(result.id).toBe('request-created');
  });

  it('fails when a submitted approval request already exists', async () => {
    const exit = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ existingSubmitted: approvalRequest() })),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ApprovalRequestAlreadySubmittedError');
  });

  it('fails when the authenticated user is not an applicant', async () => {
    const exit = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ user: user({ role: 'admin' }) })),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ApprovalRequestValidationError');
  });

  it('propagates approval request repo SQL failures', async () => {
    const exit = await Effect.runPromise(
      createApprovalRequestRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ createSubmittedError: new SqlError({ message: 'db down' }) })),
        Effect.exit
      )
    );

    expect(getFailure(exit)).toBeInstanceOf(SqlError);
  });
});

describe('admin approval request review route programs', () => {
  it('lists approval requests', async () => {
    const requests = [
      approvalRequest({ id: REQUEST_ID }),
      approvalRequest({ id: 'request-2', status: 'rejected', reason: 'Missing docs' })
    ];

    const result = await Effect.runPromise(
      listAdminApprovalRequestsRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({ user: user({ id: 'admin-1', role: 'admin' }), approvalRequests: requests })
        )
      )
    );

    expect(result.requests).toHaveLength(2);
    expect(result.requests[0]).toMatchObject({ id: REQUEST_ID, status: 'submitted' });
    expect(result.requests[0]?.applicant).toEqual({
      email: 'provider@example.com',
      role: 'service-provider',
      firstName: 'Maria',
      lastName: 'Santos'
    });
  });

  it('returns a family review packet with needs instead of services', async () => {
    const result = await Effect.runPromise(
      getAdminApprovalRequestRouteProgram(new Headers(), REQUEST_ID).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            profile: profile({ role: 'family' }),
            documentTypes: [
              documentType(),
              documentType({
                id: 'gate-1',
                name: 'Vulnerable Sector Check',
                appliesToRole: 'family'
              })
            ],
            documents: [],
            services: [],
            needs: [{ id: 'need-1', name: 'After-school care', description: null }]
          })
        )
      )
    );

    expect(result.applicantRole).toBe('family');
    expect(result.missingRequiredDocuments).toEqual([
      { documentTypeId: 'gate-1', name: 'Vulnerable Sector Check' }
    ]);
    expect(result.warnings.missingServicesOffered).toBe(false);
    expect(result.servicesNeeded).toEqual([
      { id: 'need-1', name: 'After-school care', description: null }
    ]);
  });

  it('returns an approval request review packet', async () => {
    const result = await Effect.runPromise(
      getAdminApprovalRequestRouteProgram(new Headers(), REQUEST_ID).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            documents: [],
            services: [],
            interviewedUserIds: ['provider-1']
          })
        )
      )
    );

    expect(result.approvalRequest).toMatchObject({ id: REQUEST_ID, status: 'submitted' });
    expect(result.user).toEqual({
      id: 'provider-1',
      email: 'provider@example.com',
      role: 'service-provider'
    });
    expect(result.missingRequiredDocuments).toEqual([
      { documentTypeId: 'document-type-1', name: 'Identity document' }
    ]);
    expect(result.warnings).toEqual({
      missingRequiredDocuments: [{ documentTypeId: 'document-type-1', name: 'Identity document' }],
      missingServicesOffered: true
    });
    // The same blockers the approve action refuses on, worded for the UI.
    expect(result.approvalBlockers).toEqual([
      expect.objectContaining({
        kind: 'document_missing',
        name: 'Identity document',
        message: 'Identity document has not been submitted'
      })
    ]);
  });

  it('lists an unreviewed document and a missing photo as approval blockers', async () => {
    const result = await Effect.runPromise(
      getAdminApprovalRequestRouteProgram(new Headers(), REQUEST_ID).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            profile: profile({ image: null }),
            documents: [kycDocument({ status: 'submitted' })],
            interviewedUserIds: ['provider-1']
          })
        )
      )
    );
    expect(result.approvalBlockers.map((blocker) => blocker.kind)).toEqual([
      'photo_missing',
      'document_unreviewed'
    ]);
  });

  it('lists an unvetted helper as blocked, with the vetting the reviewer acts on', async () => {
    const result = await Effect.runPromise(
      getAdminApprovalRequestRouteProgram(new Headers(), REQUEST_ID).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            documents: [kycDocument({ status: 'approved' })]
          })
        )
      )
    );
    expect(result.approvalBlockers.map((blocker) => blocker.kind)).toEqual(['vetting_incomplete']);
    expect(result.vetting).toMatchObject({ satisfied: false, metOnCall: false, via: null });
    expect(result.interviewNote).toBeNull();
  });

  it('shows the onboarding call and its internal note once the admin met the helper', async () => {
    const result = await Effect.runPromise(
      getAdminApprovalRequestRouteProgram(new Headers(), REQUEST_ID).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            documents: [kycDocument({ status: 'approved' })],
            interviewedUserIds: ['provider-1']
          })
        )
      )
    );
    expect(result.approvalBlockers).toEqual([]);
    expect(result.vetting).toMatchObject({ satisfied: true, metOnCall: true, via: 'interview' });
    expect(result.interviewNote).toBe('Met on Zoom');
  });

  it('flags blocked requests in the admin queue', async () => {
    const result = await Effect.runPromise(
      listAdminApprovalRequestsRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            approvalRequests: [approvalRequest({ id: REQUEST_ID })],
            documents: []
          })
        )
      )
    );
    expect(result.requests[0]?.approvalBlockers).toEqual([
      expect.objectContaining({ kind: 'vetting_incomplete' }),
      expect.objectContaining({ kind: 'document_missing' })
    ]);
    expect(result.requests[0]?.vetting).toMatchObject({ satisfied: false });
  });

  it('rejects an approval request with reason', async () => {
    const rejected: Array<{ id: string; reviewedBy: string; reason: string }> = [];

    const result = await Effect.runPromise(
      rejectAdminApprovalRequestRouteProgram(
        contextWithJson({ reason: 'Missing required documents.' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            onReject: (id, reviewedBy, reason) => rejected.push({ id, reviewedBy, reason })
          })
        )
      )
    );

    expect(result).toMatchObject({
      id: REQUEST_ID,
      status: 'rejected',
      reviewedBy: 'admin-1',
      reason: 'Missing required documents.'
    });
    expect(rejected).toEqual([
      { id: REQUEST_ID, reviewedBy: 'admin-1', reason: 'Missing required documents.' }
    ]);
  });

  it('sends a rejection mail to the applicant with the reason', async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      rejectAdminApprovalRequestRouteProgram(
        contextWithJson({ reason: 'Missing required documents.' }),
        new Headers(),
        REQUEST_ID
      ).pipe(Effect.provide(makeLayer({ user: user({ id: 'admin-1', role: 'admin' }), sentMails })))
    );

    expect(sentMails).toEqual([
      {
        kind: 'rejected',
        mail: {
          email: 'provider@example.com',
          name: 'Provider User',
          role: 'service-provider',
          reason: 'Missing required documents.',
          locale: 'en'
        }
      }
    ]);
  });

  it("writes the rejection in the applicant's profile language, not the admin's", async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      rejectAdminApprovalRequestRouteProgram(
        contextWithJson({ reason: 'Documents manquants.' }),
        new Headers({ cookie: 'PARAGLIDE_LOCALE=en' }),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            profile: profile({ language: 'fr' }),
            sentMails
          })
        )
      )
    );

    expect(sentMails[0]?.mail).toMatchObject({ locale: 'fr' });
  });

  it('falls back to English when the applicant has no profile', async () => {
    const sentMails: Array<{ kind: string; mail: unknown }> = [];

    await Effect.runPromise(
      rejectAdminApprovalRequestRouteProgram(
        contextWithJson({ reason: 'Missing required documents.' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            profile: profile({ userId: 'someone-else', language: 'fr' }),
            sentMails
          })
        )
      )
    );

    expect(sentMails[0]?.mail).toMatchObject({ locale: 'en' });
  });

  it('still rejects the request when the rejection mail fails', async () => {
    const result = await Effect.runPromise(
      rejectAdminApprovalRequestRouteProgram(
        contextWithJson({ reason: 'Missing required documents.' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({ user: user({ id: 'admin-1', role: 'admin' }), mailerFail: true })
        )
      )
    );

    expect(result).toMatchObject({ id: REQUEST_ID, status: 'rejected' });
  });

  it('rejects admin review access without approval-request permission', async () => {
    const exit = await Effect.runPromise(
      listAdminApprovalRequestsRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({ user: user({ id: 'admin-1', role: 'admin' }), hasPermission: false })
        ),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ForbiddenError');
  });

  it('checks the review permission (not just write) before rejecting, and denies a caller without it', async () => {
    const checkedPermissions: Array<Record<string, Array<string>>> = [];

    // Any signed-in family/helper has approvalRequest:['write'] (to submit
    // their own request) but never 'review' — the reject route must ask for
    // 'review' specifically, or such a caller could reject any request.
    const exit = await Effect.runPromise(
      rejectAdminApprovalRequestRouteProgram(
        contextWithJson({ reason: 'Missing required documents.' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            hasPermission: false,
            onCheckPermission: (permissions) => checkedPermissions.push(permissions)
          })
        ),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ForbiddenError');
    expect(checkedPermissions).toEqual([{ approvalRequest: ['review'] }]);
  });

  it('reject route requires a reason', async () => {
    const exit = await Effect.runPromise(
      rejectAdminApprovalRequestRouteProgram(
        contextWithJson({ reason: '' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(makeLayer({ user: user({ id: 'admin-1', role: 'admin' }) })),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('RequestValidationError');
  });
});

describe('admin approval queue — vouches', () => {
  it('summarises counting vouches and remarks per helper', async () => {
    const result = await Effect.runPromise(
      listAdminApprovalRequestsRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({
            approvalRequests: [approvalRequest()],
            vouches: [acceptedVouchFor('provider-1', 'v-1'), acceptedVouchFor('provider-1', 'v-2')]
          })
        )
      )
    );

    expect(result.requests[0]).toMatchObject({
      vouches: { counting: 2, hasConcern: false },
      hasGeneralRemarks: false
    });
  });

  it('flags hasGeneralRemarks when remarks are set', async () => {
    const result = await Effect.runPromise(
      listAdminApprovalRequestsRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({
            approvalRequests: [approvalRequest({ generalRemarks: 'Spoke on Tuesday.' })]
          })
        )
      )
    );

    expect(result.requests[0]).toMatchObject({ hasGeneralRemarks: true });
  });

  it('does not summarise vouches for family applicants', async () => {
    const result = await Effect.runPromise(
      listAdminApprovalRequestsRouteProgram(new Headers()).pipe(
        Effect.provide(
          makeLayer({
            user: user({ role: 'family' }),
            approvalRequests: [approvalRequest()],
            vouches: [acceptedVouchFor('provider-1', 'v-1')]
          })
        )
      )
    );

    expect(result.requests[0]).toMatchObject({ vouches: { counting: 0, hasConcern: false } });
  });
});

describe('getAdminApprovalRequestRouteProgram — vouches', () => {
  it('includes the admin vouch view for a helper applicant', async () => {
    const result = await Effect.runPromise(
      getAdminApprovalRequestRouteProgram(new Headers(), REQUEST_ID).pipe(
        Effect.provide(
          makeLayer({
            documents: [],
            services: [],
            vouches: [acceptedVouchFor('provider-1', 'v-1')]
          })
        )
      )
    );

    expect(result.vouches).toHaveLength(1);
    expect(result.vouches[0]).toMatchObject({
      voucher: { userId: 'v-1', inGoodStanding: true },
      status: 'accepted',
      counts: true
    });
    // Exactly these fields — no source IP is captured or shown.
    expect(Object.keys(result.vouches[0]).sort()).toEqual([
      'adminReason',
      'answers',
      'attestedAt',
      'counts',
      'decidedAt',
      'id',
      'relationship',
      'requestedAt',
      'status',
      'voucher'
    ]);
  });

  it('returns no vouches for a family applicant', async () => {
    const result = await Effect.runPromise(
      getAdminApprovalRequestRouteProgram(new Headers(), REQUEST_ID).pipe(
        Effect.provide(
          makeLayer({
            profile: profile({ role: 'family' }),
            documents: [],
            services: [],
            needs: []
          })
        )
      )
    );

    expect(result.vouches).toEqual([]);
  });
});

describe('PUT /admin/approval-requests/:id/remarks', () => {
  it('stores trimmed remarks, and an empty string clears them', async () => {
    const calls: Array<[string, string | null, string]> = [];

    await Effect.runPromise(
      updateGeneralRemarksRouteProgram(
        contextWithJson({ generalRemarks: '  Spoke on Tuesday, warm and clear.  ' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            onUpdateRemarks: (...args) => calls.push(args)
          })
        )
      )
    );
    await Effect.runPromise(
      updateGeneralRemarksRouteProgram(
        contextWithJson({ generalRemarks: '' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            onUpdateRemarks: (...args) => calls.push(args)
          })
        )
      )
    );

    expect(calls[0]?.[1]).toBe('Spoke on Tuesday, warm and clear.');
    expect(calls[1]?.[1]).toBeNull();
  });

  it('returns the updated request with serialised remarks timestamps', async () => {
    const result = await Effect.runPromise(
      updateGeneralRemarksRouteProgram(
        contextWithJson({ generalRemarks: 'Spoke on Tuesday.' }),
        new Headers(),
        REQUEST_ID
      ).pipe(Effect.provide(makeLayer({ user: user({ id: 'admin-1', role: 'admin' }) })))
    );

    expect(result).toMatchObject({
      id: REQUEST_ID,
      generalRemarks: 'Spoke on Tuesday.',
      generalRemarksUpdatedBy: 'admin-1'
    });
    expect(result.generalRemarksUpdatedAt).toBe('2026-06-13T00:00:00.000Z');
  });

  it('rejects remarks over the length limit', async () => {
    const exit = await Effect.runPromise(
      updateGeneralRemarksRouteProgram(
        contextWithJson({ generalRemarks: 'x'.repeat(5001) }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(makeLayer({ user: user({ id: 'admin-1', role: 'admin' }) })),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('RequestValidationError');
  });

  it('checks the review permission (not just write) and denies a caller without it', async () => {
    const checkedPermissions: Array<Record<string, Array<string>>> = [];

    // Any signed-in family/helper has approvalRequest:['write'] (to submit
    // their own request) but never 'review' — this route must ask for
    // 'review' specifically, or such a caller could set remarks on any
    // request.
    const exit = await Effect.runPromise(
      updateGeneralRemarksRouteProgram(
        contextWithJson({ generalRemarks: 'Spoke on Tuesday.' }),
        new Headers(),
        REQUEST_ID
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'admin-1', role: 'admin' }),
            hasPermission: false,
            onCheckPermission: (permissions) => checkedPermissions.push(permissions)
          })
        ),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ForbiddenError');
    expect(checkedPermissions).toEqual([{ approvalRequest: ['review'] }]);
  });
});

describe('admin approval request routes: the :id param', () => {
  it('answers a non-UUID id with DBNotFoundError (404) without touching the repo', async () => {
    let touched = 0;
    const layer = makeLayer({
      user: user({ id: 'admin-1', role: 'admin' }),
      onRequestRepoTouch: () => touched++
    });
    const exits = [
      await Effect.runPromiseExit(
        getAdminApprovalRequestRouteProgram(new Headers(), 'not-a-uuid').pipe(Effect.provide(layer))
      ),
      await Effect.runPromiseExit(
        rejectAdminApprovalRequestRouteProgram(
          contextWithJson({ reason: 'Missing required documents.' }),
          new Headers(),
          "1' OR 1=1"
        ).pipe(Effect.provide(layer))
      ),
      await Effect.runPromiseExit(
        updateGeneralRemarksRouteProgram(
          contextWithJson({ generalRemarks: 'Seems great' }),
          new Headers(),
          ''
        ).pipe(Effect.provide(layer))
      )
    ];
    for (const exit of exits) {
      expect(getFailure(exit)).toMatchObject({
        _tag: 'DBNotFoundError',
        entity: 'approvalRequest'
      });
    }
    expect(touched).toBe(0);
  });
});

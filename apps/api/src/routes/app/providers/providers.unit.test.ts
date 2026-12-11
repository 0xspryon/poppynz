import {
  dummyVouch,
  makeInMemoryApplicantInterviewRepo,
  makeVouchRepoTest,
  type VouchWithVoucher,
  DBNotFoundError,
  makeApprovalRepoTest,
  makeProviderSearchOutboxRepoTest,
  makeProviderSearchRepoTest,
  makeSafetyVerificationRepoTest,
  makeSessionRepoTest,
  makeUserProfileRepoTest,
  makeUserRepoTest,
  type ProviderSearchCandidate,
  type Session,
  type User
} from '@repo/db';
import { makeObjectStorageTest, ObjectStorageError } from '@repo/objs';
import { makeProviderSearchQueueTest } from '@repo/queue';
import { makeProviderSearchIndexTest, type ProviderSearchDocument } from '@repo/typesense';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { beforeEach, describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import {
  familyFacingVetting,
  getProviderRouteProgram,
  hasVerifiedVulnerableSectorCheck,
  searchProvidersRouteProgram
} from './providers.handler';

const user = (overrides: Partial<User> = {}): User => ({
  id: 'family-1',
  name: 'Family User',
  email: 'family@example.com',
  emailVerified: true,
  image: null,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  isAnonymous: false,
  role: 'family',
  banned: false,
  banReason: null,
  banExpires: null,
  phoneNumber: null,
  phoneNumberVerified: null,
  ...overrides
});

const session = (): Session => ({
  id: 'session-1',
  expiresAt: new Date('2026-06-13T00:00:00.000Z'),
  token: 'token',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  ipAddress: null,
  userAgent: null,
  userId: 'family-1',
  impersonatedBy: null,
  activeOrganizationId: null
});

const providerDocument = (
  overrides: Partial<ProviderSearchDocument> = {}
): ProviderSearchDocument => ({
  id: 'provider-1',
  userId: 'provider-1',
  displayName: 'Provider User',
  firstName: 'Provider',
  lastName: 'User',
  shortBio: 'Experienced caregiver',
  image: 'users/provider-1/public/profile-pictures/pic.png',
  city: 'Toronto',
  cityNormalized: 'toronto',
  stateProvince: 'ON',
  country: 'CA',
  location: [43.6532, -79.3832],
  services: ['Childcare'],
  servicesNormalized: ['childcare'],
  serviceDescriptions: ['After-school care'],
  serviceNamesText: 'Childcare',
  minHourlyRateCents: 2500,
  maxHourlyRateCents: 2500,
  currencies: ['CAD'],
  approvalExpiresAt: new Date('2027-01-01T00:00:00.000Z').getTime(),
  updatedAt: new Date('2026-06-12T00:00:00.000Z').getTime(),
  ...overrides
});

const candidate = (
  userId = 'provider-1',
  overrides: Partial<ProviderSearchCandidate['profile']> = {}
): ProviderSearchCandidate => ({
  profile: {
    userId,
    language: 'en',
    firstName: 'Provider',
    lastName: 'User',
    gender: null,
    phoneNumber: null,
    dateOfBirth: null,
    address: null,
    city: 'Toronto',
    postalCode: null,
    country: 'CA',
    stateProvince: 'ON',
    shortBio: 'Experienced caregiver',
    googlePlaceId: null,
    latitude: 43.6532,
    longitude: -79.3832,
    image: 'users/provider-1/public/profile-pictures/pic.png',
    email: 'provider@example.com',
    role: 'service-provider',
    banned: false,
    banExpires: null,
    ...overrides
  },
  approval: {
    id: '00000000-0000-7000-8000-000000000001',
    userId,
    approvalRequestId: '00000000-0000-7000-8000-000000000002',
    approvedBy: 'admin-1',
    expiresAt: new Date('2027-01-01T00:00:00.000Z'),
    status: 'approved',
    reason: null,
    createdAt: new Date('2026-06-12T00:00:00.000Z'),
    updatedAt: new Date('2026-06-12T00:00:00.000Z')
  },
  // A current verified safety verdict: approval alone no longer lists a helper.
  verification: { expiresOn: '2099-01-01' },
  services: [
    {
      id: '00000000-0000-7000-8000-000000000003',
      userId,
      catalogueServiceId: null,
      catalogueBaseRateCents: null,
      reviewStatus: 'approved',
      reviewedBy: null,
      reviewedAt: null,
      reviewReason: null,
      name: 'Childcare',
      description: 'After-school care',
      hourlyRateCents: 2500,
      currency: 'CAD',
      createdAt: new Date('2026-06-12T00:00:00.000Z'),
      updatedAt: new Date('2026-06-12T00:00:00.000Z'),
      deletedAt: null
    }
  ]
});

const getFailure = <E>(exit: Exit.Exit<unknown, E>) => {
  if (!Exit.isFailure(exit)) throw new Error('Expected effect to fail');
  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) throw new Error('Expected typed failure');
  return failure.value;
};

const makeLayer = (
  options: {
    hasPermission?: boolean;
    /** Whether the searching family holds a live approval (default true). */
    approved?: boolean;
    hasLocation?: boolean;
    documents?: Array<ProviderSearchDocument>;
    searchPages?: Array<Array<ProviderSearchDocument>>;
    indexTotal?: number;
    candidates?: Array<ProviderSearchCandidate>;
    imageUrlError?: ObjectStorageError;
    reconciledUserIds?: Array<string>;
    cityFacets?: Array<{ value: string; count: number }>;
    /** Vouches for the viewed helper, and whether an admin met them. */
    vouches?: Array<VouchWithVoucher>;
    interviewed?: boolean;
  } = {}
) => {
  const currentUser = user();
  const currentSession = session();
  const searchPages = options.searchPages ?? [options.documents ?? [providerDocument()]];
  const indexTotal = options.indexTotal ?? searchPages.flat().length;
  const candidates = options.candidates ?? [candidate()];

  return Layer.mergeAll(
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
    makeInMemoryApplicantInterviewRepo(
      options.interviewed
        ? [
            {
              id: 'interview-1',
              applicantUserId: 'provider-1',
              confirmedByUserId: 'admin-1',
              note: 'internal note',
              createdAt: new Date('2026-06-12T00:00:00.000Z'),
              deletedAt: null,
              deletedByUserId: null
            }
          ]
        : []
    ).layer,
    // Safety verification now gates both roles; these suites assert other
    // behaviour, so the applicant is verified unless a test says otherwise.
    makeSafetyVerificationRepoTest({
      findLive: () =>
        Effect.succeed({ id: 'sv-1', status: 'verified', expiresOn: '2099-01-01' } as never),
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
    makeObjectStorageTest({
      ensureBucketExists: () => Effect.void,
      ensurePublicReadBucket: () => Effect.void,
      ensureBucketCors: () => Effect.void,
      checkBucketExists: () => Effect.void,
      createPresignedPutUrl: () =>
        Effect.fail(
          new ObjectStorageError({
            operation: 'presignPutObject',
            bucket: 'unused',
            cause: 'not used'
          })
        ),
      createPresignedGetUrl: (input) =>
        options.imageUrlError
          ? Effect.fail(options.imageUrlError)
          : Effect.succeed({
              url: `https://files.example.com/${input.bucket}/${input.key}?sig=test`,
              expiresAt: new Date('2026-06-12T00:05:00.000Z')
            })
    }),
    // Families browse helpers only once approved, exactly like helpers
    // browse families; approved unless a test says otherwise.
    makeApprovalRepoTest({
      findCurrentByUserId: (userId) =>
        (options.approved ?? true)
          ? Effect.succeed({
              id: 'approval-1',
              userId,
              approvalRequestId: 'request-1',
              approvedBy: 'admin-1',
              expiresAt: new Date('2027-01-01T00:00:00.000Z'),
              status: 'approved',
              reason: null,
              notifiedExpiresInOneMonthAt: null,
              notifiedExpiresInTwoWeeksAt: null,
              notifiedExpiresInOneWeekAt: null,
              notifiedExpiresInTwoDaysAt: null,
              createdAt: new Date('2026-06-12T00:00:00.000Z'),
              updatedAt: new Date('2026-06-12T00:00:00.000Z')
            })
          : Effect.fail(new DBNotFoundError({ entity: 'approval', value: userId }))
    }),
    makeAuthServiceTest({
      getSession: () =>
        Effect.succeed({ user: { id: currentUser.id }, session: { id: currentSession.id } }),
      userHasPermission: () => Effect.succeed(options.hasPermission ?? true)
    }),
    makeUserRepoTest({
      findById: (id) =>
        id === currentUser.id
          ? Effect.succeed(currentUser)
          : Effect.fail(new DBNotFoundError({ entity: 'user', value: id })),
      findByEmail: () => Effect.succeed(currentUser)
    }),
    makeSessionRepoTest({
      findById: (id) =>
        id === currentSession.id
          ? Effect.succeed(currentSession)
          : Effect.fail(new DBNotFoundError({ entity: 'session', value: id }))
    }),
    makeUserProfileRepoTest({
      create: (input) =>
        Effect.succeed({ userId: input.userId, language: input.language } as never),
      findByUserId: (userId) =>
        Effect.succeed({
          userId,
          email: currentUser.email,
          role: currentUser.role,
          language: 'en',
          firstName: 'Family',
          lastName: 'User',
          gender: null,
          phoneNumber: null,
          dateOfBirth: null,
          address: null,
          city: 'Toronto',
          postalCode: null,
          country: 'CA',
          stateProvince: 'ON',
          shortBio: null,
          googlePlaceId: null,
          latitude: options.hasLocation === false ? null : 43.6532,
          longitude: options.hasLocation === false ? null : -79.3832
        }),
      updateByUserId: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: id })),
      updateLocationByUserId: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: id }))
    }),
    makeProviderSearchRepoTest({
      findCandidateByUserId: (userId) => {
        const found = candidates.find((entry) => entry.profile.userId === userId);
        return found
          ? Effect.succeed(found)
          : Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: userId }));
      },
      listCandidatesByUserIds: (userIds) =>
        Effect.succeed(candidates.filter((entry) => userIds.includes(entry.profile.userId))),
      listServiceProviderUserIds: () =>
        Effect.succeed(candidates.map((entry) => entry.profile.userId))
    }),
    makeProviderSearchOutboxRepoTest({
      createPending: (userId) => Effect.succeed({ id: `outbox-${userId}` } as never),
      listUnresolved: () => Effect.succeed([]),
      markProcessing: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'providerSearchOutbox', value: id })),
      markProcessed: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'providerSearchOutbox', value: id })),
      markFailed: (id) =>
        Effect.fail(new DBNotFoundError({ entity: 'providerSearchOutbox', value: id })),
      markSupersededBefore: () => Effect.succeed(0)
    }),
    makeProviderSearchQueueTest({
      enqueueReconcile: (input) => {
        options.reconciledUserIds?.push(input.userId);
        return Effect.succeed({ id: 'job-1', name: 'reconcile-provider' });
      },
      enqueueReindex: () => Effect.succeed({ id: 'job-3', name: 'reindex-all-providers' })
    }),
    makeProviderSearchIndexTest({
      ensureCollection: () => Effect.void,
      reconcileProvider: () => Effect.void,
      reindexAllProviders: () => Effect.succeed({ indexed: 0, deletedStale: 0 }),
      getProvider: () => Effect.succeed(searchPages[0]?.[0] ?? providerDocument()),
      searchProviders: (input) =>
        Effect.succeed({
          providers: searchPages[input.page - 1] ?? [],
          pagination: { page: input.page, perPage: input.perPage, total: indexTotal }
        }),
      listCityFacets: () => Effect.succeed(options.cityFacets ?? [])
    })
  );
};

describe('provider search route program', () => {
  beforeEach(() => {
    process.env.OBJS_KYC_BUCKET = 'kyc-documents';
    process.env.OBJS_PUBLIC_BUCKET = 'public-assets';
  });

  it('returns public provider search results', async () => {
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), { q: 'childcare' }).pipe(
        Effect.provide(makeLayer())
      )
    );

    expect(result.providers).toEqual([
      expect.objectContaining({
        userId: 'provider-1',
        location: { city: 'Toronto', stateProvince: 'ON', country: 'CA' }
      })
    ]);
    expect(result.providers[0]).not.toHaveProperty('location.location');
  });

  it('returns city facet options for the filter dropdown', async () => {
    const cityFacets = [
      { value: 'Mississauga', count: 3 },
      { value: 'Port Credit', count: 1 }
    ];
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {}).pipe(Effect.provide(makeLayer({ cityFacets })))
    );

    expect(result.facets.city).toEqual(cityFacets);
  });

  it('replaces the stored image key with a presigned URL', async () => {
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {}).pipe(Effect.provide(makeLayer()))
    );

    expect(result.providers[0]?.image).toBe(
      'https://files.example.com/public-assets/users/provider-1/public/profile-pictures/pic.png?sig=test'
    );
  });

  it('returns a null image for providers without a profile picture', async () => {
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {}).pipe(
        Effect.provide(makeLayer({ candidates: [candidate('provider-1', { image: null })] }))
      )
    );

    expect(result.providers[0]?.image).toBeNull();
  });

  it('serves current database values instead of stale index values', async () => {
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {}).pipe(
        Effect.provide(
          makeLayer({
            documents: [
              providerDocument({
                displayName: 'Stale Name',
                firstName: 'Stale',
                lastName: 'Name',
                shortBio: 'Stale bio'
              })
            ],
            candidates: [candidate()]
          })
        )
      )
    );

    expect(result.providers[0]?.displayName).toBe('Provider User');
    expect(result.providers[0]?.shortBio).toBe('Experienced caregiver');
  });

  it('drops index hits the database no longer considers eligible and schedules their reconcile', async () => {
    const reconciledUserIds: Array<string> = [];
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {}).pipe(
        Effect.provide(
          makeLayer({
            documents: [
              providerDocument(),
              providerDocument({ id: 'provider-2', userId: 'provider-2' }),
              providerDocument({ id: 'provider-3', userId: 'provider-3' })
            ],
            candidates: [
              candidate(),
              candidate('provider-2', { banned: true, banExpires: null })
              // provider-3 has no candidate at all (deleted user).
            ],
            reconciledUserIds
          })
        )
      )
    );

    expect(result.providers.map((provider) => provider.userId)).toEqual(['provider-1']);
    expect(result.pagination.total).toBe(1);
    expect(reconciledUserIds.sort()).toEqual(['provider-2', 'provider-3']);
  });

  it('leaves the excluded helper out without scheduling a reconcile (Find a replacement)', async () => {
    const reconciledUserIds: Array<string> = [];
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {
        service: 'Childcare',
        excludeUserId: 'provider-1'
      }).pipe(
        Effect.provide(
          makeLayer({
            documents: [
              providerDocument(),
              providerDocument({ id: 'provider-2', userId: 'provider-2' })
            ],
            candidates: [candidate(), candidate('provider-2')],
            reconciledUserIds
          })
        )
      )
    );

    expect(result.providers.map((provider) => provider.userId)).toEqual(['provider-2']);
    expect(result.pagination.total).toBe(1);
    expect(reconciledUserIds).toEqual([]);
  });

  it('backfills the page from later index pages when candidates are stale', async () => {
    const reconciledUserIds: Array<string> = [];
    // perPage=2 -> the handler fetches candidate pages of 4. Page one is
    // entirely stale, so it must fetch index page two to fill the result page.
    const stale = (id: string) => providerDocument({ id, userId: id });
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), { perPage: '2' }).pipe(
        Effect.provide(
          makeLayer({
            searchPages: [
              [stale('stale-1'), stale('stale-2'), stale('stale-3'), stale('stale-4')],
              [providerDocument({ id: 'provider-5', userId: 'provider-5' })]
            ],
            indexTotal: 5,
            candidates: [candidate('provider-5')],
            reconciledUserIds
          })
        )
      )
    );

    expect(result.providers.map((provider) => provider.userId)).toEqual(['provider-5']);
    expect(result.pagination.total).toBe(1);
    expect(reconciledUserIds).toHaveLength(4);
  });

  it('shows a search result without its photo when the photo link cannot be signed (UAT #26)', async () => {
    const result = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {}).pipe(
        Effect.provide(
          makeLayer({
            imageUrlError: new ObjectStorageError({
              operation: 'presignGetObject',
              bucket: 'public-assets',
              cause: 'down'
            })
          })
        )
      )
    );

    expect(result.providers.length).toBeGreaterThan(0);
    expect(result.providers[0]?.image).toBeNull();
  });

  it('rejects lat/lng query parameters', async () => {
    const exit = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), { lat: '43', lng: '-79' }).pipe(
        Effect.provide(makeLayer()),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ProviderSearchRequestValidationError');
  });

  it('requires saved user location for radius search', async () => {
    const exit = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), { radiusKm: '10' }).pipe(
        Effect.provide(makeLayer({ hasLocation: false })),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ProviderSearchRequestValidationError');
  });

  it('blocks a family without a live approval from searching', async () => {
    const exit = await Effect.runPromiseExit(
      searchProvidersRouteProgram(new Headers(), {}).pipe(
        Effect.provide(makeLayer({ approved: false }))
      )
    );
    expect(getFailure(exit)).toMatchObject({ _tag: 'ApprovalRequiredError', role: 'family' });
  });

  it('requires provider search read permission', async () => {
    const exit = await Effect.runPromise(
      searchProvidersRouteProgram(new Headers(), {}).pipe(
        Effect.provide(makeLayer({ hasPermission: false })),
        Effect.exit
      )
    );

    expect(getFailure(exit)._tag).toBe('ForbiddenError');
  });
});

const acceptedVouch = (
  voucherUserId: string,
  voucherRole: 'family' | 'service-provider'
): VouchWithVoucher => ({
  ...dummyVouch,
  id: `vouch-${voucherUserId}`,
  applicantUserId: 'provider-1',
  voucherUserId,
  voucherRole,
  status: 'accepted',
  voucher: {
    name: 'Voucher',
    email: `${voucherUserId}@example.com`,
    firstName: null,
    lastName: null,
    banned: false,
    banExpires: null,
    emailVerified: true,
    hasLiveApproval: true
  }
});

describe('provider profile route program: what families see about vetting', () => {
  beforeEach(() => {
    process.env.OBJS_KYC_BUCKET = 'kyc-documents';
    process.env.OBJS_PUBLIC_BUCKET = 'public-assets';
  });

  it('tells a family the helper was interviewed and how many members vouch, never who', async () => {
    const result = await Effect.runPromise(
      getProviderRouteProgram(new Headers(), 'provider-1').pipe(
        Effect.provide(
          makeLayer({
            interviewed: true,
            vouches: [acceptedVouch('family-9', 'family'), acceptedVouch('helper-9', 'service-provider')]
          })
        )
      )
    );
    expect(result.vetting).toEqual({
      safetyVerified: true,
      vulnerableSectorCheck: false,
      interviewedByPoppynz: true,
      vouchCount: 2
    });
    expect(JSON.stringify(result)).not.toContain('family-9');
    expect(JSON.stringify(result)).not.toContain('internal note');
  });

  it('reports no interview and no vouches when there are none', async () => {
    const result = await Effect.runPromise(
      getProviderRouteProgram(new Headers(), 'provider-1').pipe(Effect.provide(makeLayer()))
    );
    expect(result.vetting).toEqual({
      safetyVerified: true,
      vulnerableSectorCheck: false,
      interviewedByPoppynz: false,
      vouchCount: 0
    });
  });
});

describe('familyFacingVetting', () => {
  it('adds family and helper vouches together', () => {
    expect(
      familyFacingVetting({
        vouchedByFamilies: 1,
        vouchedByHelpers: 3,
        metOnCall: false,
        metOnCallAt: null,
        satisfied: true,
        via: 'vouches'
      })
    ).toEqual({
      safetyVerified: true,
      vulnerableSectorCheck: false,
      interviewedByPoppynz: false,
      vouchCount: 4
    });
  });
});

describe('hasVerifiedVulnerableSectorCheck (the VSC badge)', () => {
  const today = '2026-12-11';
  it('shows for a current, verified uploaded VSC', () => {
    expect(
      hasVerifiedVulnerableSectorCheck(
        { status: 'verified', expiresOn: '2027-06-01', route: 'uploaded_document' },
        today
      )
    ).toBe(true);
  });

  it('does not show for a Credibled criminal check, one under review, or a lapsed VSC', () => {
    for (const verdict of [
      { status: 'verified', expiresOn: '2027-06-01', route: 'credibled' },
      { status: 'review_required', expiresOn: '2027-06-01', route: 'uploaded_document' },
      { status: 'verified', expiresOn: '2026-12-01', route: 'uploaded_document' }
    ] as const) {
      expect(hasVerifiedVulnerableSectorCheck(verdict as never, today)).toBe(false);
    }
    expect(hasVerifiedVulnerableSectorCheck(null, today)).toBe(false);
  });
});

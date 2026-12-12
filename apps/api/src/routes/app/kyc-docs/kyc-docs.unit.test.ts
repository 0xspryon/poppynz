import { SqlError } from '@effect/sql/SqlError';
import {
  DBNotFoundError,
  makeKycDocumentRepoTest,
  makeKycDocumentTypeRepoTest,
  makeCheckOrderRepoTest,
  makeSafetyVerificationRepoTest,
  makeSessionRepoTest,
  makeUserProfileRepoTest,
  makeUserRepoTest,
  type KycDocument,
  type KycDocumentSubmitInput,
  type KycDocumentType,
  type KycDocumentTypeCreateInput,
  type KycDocumentTypeUpdateInput,
  type Session,
  type User
} from '@repo/db';
import { makeProviderSearchOutboxRepoTest } from '@repo/db';
import { makeProviderSearchQueueTest } from '@repo/queue';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import { adminRole, familyRole, spRole } from '@/api/lib/auth-roles';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import { makeMailerTest, MailerError, type DocumentRejectedMail } from '@/api/lib/mailer';
import {
  createKycDocumentTypeRouteProgram,
  deleteKycDocumentTypeRouteProgram,
  listKycDocumentTypesRouteProgram,
  reviewAdminKycDocumentRouteProgram,
  submitKycDocumentRouteProgram,
  updateAdminKycDocumentRouteProgram,
  updateKycDocumentTypeRouteProgram
} from './kyc-docs.handler';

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

const documentType = (overrides: Partial<KycDocumentType> = {}): KycDocumentType => ({
  id: 'document-type-1',
  name: 'Government ID',
  appliesToRole: 'service-provider',
  isOptional: false,
  requiresExpiryDate: true,
  validityMonths: null,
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

const kycDocument = (overrides: Partial<KycDocument> = {}): KycDocument => ({
  issuedOn: null,
  reviewedBy: null,
  reviewedAt: null,
  uploadedBy: 'provider-1',
  id: 'kyc-document-1',
  userId: 'provider-1',
  documentTypeId: 'document-type-1',
  filename: 'government-id.pdf',
  fileKey: 'users/provider-1/kyc/document-type-1/government-id.pdf',
  expiryDate: new Date('2027-06-12T00:00:00.000Z'),
  status: 'submitted',
  source: 'upload',
  reason: null,
  reasonCode: null,
  decisionNotifiedAt: null,
  deletedAt: null,
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  ...overrides
});

const contextWithJson = (body: unknown) =>
  ({ req: { json: async () => body } }) as HonoContext<HonoEnv>;

const getFailure = <E>(exit: Exit.Exit<unknown, E>) => {
  if (!Exit.isFailure(exit)) throw new Error('Expected effect to fail');
  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) throw new Error('Expected typed failure');
  return failure.value;
};

const makeLayer = (
  options: {
    user?: User;
    hasPermission?: boolean;
    /** Decide permission checks against a real role's grants instead. */
    grantedBy?: { authorize: (request: never) => { success: boolean } };
    type?: KycDocumentType | null;
    /** Every active type, when a test needs more than the one under edit. */
    types?: Array<KycDocumentType>;
    document?: KycDocument | null;
    createTypeError?: SqlError;
    submitError?: SqlError;
    onCreateType?: (input: KycDocumentTypeCreateInput) => void;
    onUpdateType?: (input: KycDocumentTypeUpdateInput) => void;
    onSubmit?: (input: KycDocumentSubmitInput) => void;
    openOrder?: { id: string; status: string } | null;
    orderItems?: Array<{ id: string; documentTypeId: string }>;
    onRemoveItem?: (itemId: string) => void;
    onReview?: (
      id: string,
      input: {
        status: string;
        reason: string | null;
        reasonCode?: string | null;
        reviewedBy: string;
      }
    ) => void;
    reconciled?: Array<string>;
    /** The applicant, when somebody else (an admin) is calling. */
    applicant?: User;
    rejectionMails?: Array<DocumentRejectedMail>;
    mailFails?: boolean;
    /** The admin impersonating the caller, if any. */
    impersonatedBy?: string;
  } = {}
) => {
  const currentUser = options.user ?? user();
  const currentSession = session({
    userId: currentUser.id,
    impersonatedBy: options.impersonatedBy ?? null
  });
  const currentType = options.type === undefined ? documentType() : options.type;
  const currentDocument = options.document === undefined ? kycDocument() : options.document;

  return Layer.mergeAll(
    makeMailerTest({
      sendDocumentRejected: (mail) =>
        options.mailFails
          ? Effect.fail(new MailerError({ cause: 'down' }))
          : Effect.sync(() => void options.rejectionMails?.push(mail))
    }),
    makeUserProfileRepoTest({
      create: () => Effect.die('not used'),
      findByUserId: (userId) => Effect.succeed({ userId, language: 'fr' } as never),
      updateByUserId: () => Effect.die('not used'),
      updateLocationByUserId: () => Effect.die('not used')
    }),
    makeProviderSearchQueueTest({
      enqueueReconcile: (job) => {
        options.reconciled?.push(job.userId);
        return Effect.succeed({ id: 'job-1', name: 'reconcile-provider' });
      },
      enqueueReindex: () => Effect.succeed({ id: 'job-2', name: 'reindex-all-providers' })
    }),
    makeProviderSearchOutboxRepoTest({
      createPending: (userId) =>
        Effect.succeed({
          id: 'outbox-1',
          userId,
          status: 'pending',
          attempts: 0,
          lastError: null,
          processedAt: null,
          createdAt: new Date('2026-06-12T00:00:00.000Z'),
          updatedAt: new Date('2026-06-12T00:00:00.000Z')
        }),
      listUnresolved: () => Effect.succeed([]),
      markProcessing: () => Effect.die('not used'),
      markProcessed: () => Effect.die('not used'),
      markFailed: () => Effect.die('not used'),
      markSupersededBefore: () => Effect.succeed(0)
    }),
    // The checklist reads a gate type's status from the verification record.
    makeSafetyVerificationRepoTest({
      findLive: () => Effect.succeed(null),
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
    // Uploading yourself drops the matching item from an unpaid Credibled
    // basket; unless a test says otherwise there is no basket to find.
    makeCheckOrderRepoTest({
      findById: () => Effect.fail(new DBNotFoundError({ entity: 'checkOrder', value: '' })),
      findOpen: () => Effect.succeed((options.openOrder ?? null) as never),
      findByCredibledUuid: () => Effect.succeed(null),
      create: () => Effect.fail(new DBNotFoundError({ entity: 'x', value: '' }) as never),
      update: () => Effect.fail(new DBNotFoundError({ entity: 'x', value: '' })),
      claimForPayment: () => Effect.succeed(null),
      advance: () => Effect.succeed(null),
      complete: () => Effect.succeed(null),
      listInFlight: () => Effect.succeed([]),
      listAwaitingPlacement: () => Effect.succeed([]),
      listItems: () => Effect.succeed((options.orderItems ?? []) as never),
      listWithItems: () => Effect.succeed([]),
      addItem: () => Effect.fail(new DBNotFoundError({ entity: 'x', value: '' }) as never),
      removeItem: (_orderId, itemId) => {
        options.onRemoveItem?.(itemId);
        return Effect.succeed({ id: itemId } as never);
      }
    }),
    makeAuthServiceTest({
      getSession: () =>
        Effect.succeed({ user: { id: currentUser.id }, session: { id: currentSession.id } }),
      userHasPermission: (_headers, permissions) =>
        Effect.succeed(
          options.grantedBy
            ? options.grantedBy.authorize(permissions as never).success
            : (options.hasPermission ?? true)
        )
    }),
    makeUserRepoTest({
      findById: (id) =>
        id === currentUser.id
          ? Effect.succeed(currentUser)
          : id === options.applicant?.id
            ? Effect.succeed(options.applicant)
            : Effect.fail(new DBNotFoundError({ entity: 'user', value: id })),
      findByEmail: () => Effect.succeed(currentUser)
    }),
    makeSessionRepoTest({
      findById: (id) =>
        id === currentSession.id
          ? Effect.succeed(currentSession)
          : Effect.fail(new DBNotFoundError({ entity: 'session', value: id }))
    }),
    makeKycDocumentTypeRepoTest({
      listActive: () => Effect.succeed(options.types ?? (currentType ? [currentType] : [])),
      findActiveById: (id) =>
        currentType?.id === id && currentType.deletedAt === null
          ? Effect.succeed(currentType)
          : Effect.fail(new DBNotFoundError({ entity: 'kycDocumentType', value: id })),
      create: (input) => {
        options.onCreateType?.(input);
        return options.createTypeError
          ? Effect.fail(options.createTypeError)
          : Effect.succeed(documentType(input));
      },
      update: (id, input) => {
        options.onUpdateType?.(input);
        return currentType?.id === id
          ? Effect.succeed({ ...currentType, ...input })
          : Effect.fail(new DBNotFoundError({ entity: 'kycDocumentType', value: id }));
      },
      softDelete: (id) =>
        currentType?.id === id
          ? Effect.succeed({ ...currentType, deletedAt: new Date('2026-06-13T00:00:00.000Z') })
          : Effect.fail(new DBNotFoundError({ entity: 'kycDocumentType', value: id }))
    }),
    makeKycDocumentRepoTest({
      findByIdWithType: (id) =>
        currentDocument?.id === id && currentType
          ? Effect.succeed({ ...currentDocument, documentType: currentType })
          : Effect.fail(new DBNotFoundError({ entity: 'kycDocument', value: id })),
      findByUserId: () => Effect.succeed([]),
      findByUserIdWithTypes: () => Effect.succeed([]),
      submit: (input) => {
        options.onSubmit?.(input);
        return options.submitError
          ? Effect.fail(options.submitError)
          : Effect.succeed(kycDocument(input));
      },
      updateExpiryDate: (id, expiryDate) =>
        currentDocument?.id === id
          ? Effect.succeed({ ...currentDocument, expiryDate })
          : Effect.fail(new DBNotFoundError({ entity: 'kycDocument', value: id })),
      approveSubmittedByUserId: () => Effect.succeed([]),
      review: (id, input) => {
        options.onReview?.(id, input);
        return currentDocument?.id === id
          ? Effect.succeed({
              ...currentDocument,
              status: input.status,
              reason: input.reason,
              reviewedBy: input.reviewedBy,
              reviewedAt: new Date('2026-06-14T00:00:00.000Z')
            })
          : Effect.fail(new DBNotFoundError({ entity: 'kycDocument', value: id }));
      }
    })
  );
};

describe('KYC route programs', () => {
  it('lists the newest document type first and the rest alphabetically', async () => {
    const types = [
      documentType({ id: 'b', name: 'Police Check', createdAt: new Date('2026-06-10T00:00:00Z') }),
      documentType({ id: 'a', name: 'apostille', createdAt: new Date('2026-06-11T00:00:00Z') }),
      documentType({
        id: 'c',
        name: 'Driver Licence',
        createdAt: new Date('2026-06-14T00:00:00Z')
      }),
      documentType({
        id: 'd',
        name: 'Birth Certificate',
        createdAt: new Date('2026-06-12T00:00:00Z')
      })
    ];
    const result = await Effect.runPromise(
      listKycDocumentTypesRouteProgram().pipe(Effect.provide(makeLayer({ types })))
    );

    expect(result.map((type) => type.name)).toEqual([
      'Driver Licence',
      'apostille',
      'Birth Certificate',
      'Police Check'
    ]);
  });

  it('lists nothing when there are no document types', async () => {
    const result = await Effect.runPromise(
      listKycDocumentTypesRouteProgram().pipe(Effect.provide(makeLayer({ types: [] })))
    );
    expect(result).toEqual([]);
  });

  it('creates a document type with default service-provider role', async () => {
    const created: Array<KycDocumentTypeCreateInput> = [];
    const result = await Effect.runPromise(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: ' Vulnerable Sector Check ',
          isOptional: false,
          requiresExpiryDate: true
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ onCreateType: (input) => created.push(input) })))
    );

    expect(result).toMatchObject({
      name: 'Vulnerable Sector Check',
      appliesToRole: 'service-provider',
      isOptional: false,
      requiresExpiryDate: true
    });
    expect(created).toEqual([
      {
        name: 'Vulnerable Sector Check',
        isOptional: false,
        requiresExpiryDate: true,
        appliesToRole: 'service-provider'
      }
    ]);
  });

  it('round-trips the Credibled check type on create and update', async () => {
    const created: Array<KycDocumentTypeCreateInput> = [];
    const result = await Effect.runPromise(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: 'Criminal record check',
          isOptional: false,
          requiresExpiryDate: true,
          credibledCheckTypeValue: 'request_enhanced_criminal_record_check',
          credibledCostCents: 4500
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ onCreateType: (input) => created.push(input) })))
    );
    expect(result).toMatchObject({
      credibledCheckTypeValue: 'request_enhanced_criminal_record_check'
    });
    expect(created[0]).toMatchObject({
      credibledCheckTypeValue: 'request_enhanced_criminal_record_check'
    });

    const updates: Array<KycDocumentTypeUpdateInput> = [];
    const updated = await Effect.runPromise(
      updateKycDocumentTypeRouteProgram(
        contextWithJson({
          credibledCheckTypeValue: 'request_motor_vehicle_records',
          credibledCostCents: 2500
        }),
        new Headers(),
        'document-type-1'
      ).pipe(Effect.provide(makeLayer({ onUpdateType: (input) => updates.push(input) })))
    );
    expect(updated).toMatchObject({ credibledCheckTypeValue: 'request_motor_vehicle_records' });
    expect(updates).toEqual([
      { credibledCheckTypeValue: 'request_motor_vehicle_records', credibledCostCents: 2500 }
    ]);
  });

  it('drops the matching Credibled basket item when you upload it yourself', async () => {
    // Uploading supersedes having Credibled fetch it — nobody should be
    // charged for a check they have just provided.
    const removed: Array<string> = [];
    await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'a.pdf',
          fileKey: 'users/provider-1/a.pdf',
          expiryDate: '2030-01-01T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(
        Effect.provide(
          makeLayer({
            openOrder: { id: 'order-1', status: 'draft' },
            orderItems: [{ id: 'item-1', documentTypeId: 'document-type-1' }],
            onRemoveItem: (id) => removed.push(id)
          })
        )
      )
    );

    expect(removed).toEqual(['item-1']);
  });

  it('leaves the basket alone when the uploaded type is not queued', async () => {
    const removed: Array<string> = [];
    await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'a.pdf',
          fileKey: 'users/provider-1/a.pdf',
          expiryDate: '2030-01-01T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(
        Effect.provide(
          makeLayer({
            openOrder: { id: 'order-1', status: 'draft' },
            orderItems: [{ id: 'item-9', documentTypeId: 'other-type' }],
            onRemoveItem: (id) => removed.push(id)
          })
        )
      )
    );

    expect(removed).toEqual([]);
  });

  it('refuses to make a document type fetchable without a price', async () => {
    // A priceless fetchable type would quote the applicant nothing for a check
    // Poppynz still gets billed for.
    const exit = await Effect.runPromiseExit(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: 'Driver abstract',
          isOptional: true,
          requiresExpiryDate: false,
          credibledCheckTypeValue: 'request_motor_vehicle_records'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({})))
    );
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it('refuses a price on an upload-only document type', async () => {
    const exit = await Effect.runPromiseExit(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: 'Vulnerable sector check',
          isOptional: true,
          requiresExpiryDate: true,
          credibledCheckTypeValue: null,
          credibledCostCents: 4500
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({})))
    );
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it('refuses a province without a country, which would be silently ignored', async () => {
    const exit = await Effect.runPromiseExit(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: 'Quebec court check',
          isOptional: true,
          requiresExpiryDate: false,
          provinceCode: 'QC'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({})))
    );
    expect(getFailure(exit)).toMatchObject({
      _tag: 'KycValidationError',
      message: 'A province only applies with a country: set the country too.'
    });
  });

  it('checks the province against the merged country on update', async () => {
    // Setting only the province on a type with no country is refused…
    const refused = await Effect.runPromiseExit(
      updateKycDocumentTypeRouteProgram(
        contextWithJson({ provinceCode: 'QC' }),
        new Headers(),
        'document-type-1'
      ).pipe(Effect.provide(makeLayer({ type: documentType({ isOptional: true }) })))
    );
    expect(getFailure(refused)).toMatchObject({ _tag: 'KycValidationError' });

    // …and accepted on a type that already has its country.
    const accepted = await Effect.runPromiseExit(
      updateKycDocumentTypeRouteProgram(
        contextWithJson({ provinceCode: 'QC' }),
        new Headers(),
        'document-type-1'
      ).pipe(
        Effect.provide(makeLayer({ type: documentType({ isOptional: true, countryCode: 'CA' }) }))
      )
    );
    expect(Exit.isSuccess(accepted)).toBe(true);
  });

  it('allows the one safety gate a role is entitled to', async () => {
    const created: Array<KycDocumentTypeCreateInput> = [];
    await Effect.runPromise(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: 'Vulnerable Sector Check',
          isOptional: false,
          requiresExpiryDate: true,
          isSafetyGate: true
        }),
        new Headers()
      ).pipe(
        Effect.provide(makeLayer({ type: null, onCreateType: (input) => created.push(input) }))
      )
    );
    expect(created[0]).toMatchObject({ isSafetyGate: true });
  });

  it('refuses a second safety gate for the same role', async () => {
    // Two gates would put two checklist entries in front of the applicant,
    // both reading the same verdict.
    const exit = await Effect.runPromiseExit(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: 'Criminal Record Check',
          isOptional: false,
          requiresExpiryDate: false,
          isSafetyGate: true
        }),
        new Headers()
      ).pipe(
        Effect.provide(
          makeLayer({
            type: documentType({
              id: 'gate-1',
              name: 'Vulnerable Sector Check',
              isSafetyGate: true
            })
          })
        )
      )
    );
    expect(getFailure(exit)._tag).toBe('KycDocumentTypeConflictError');
  });

  it('refuses to promote a type to the gate while another type holds it', async () => {
    // Checked against the merged state, so a PATCH carrying only the flag is
    // caught the same way a create is.
    const exit = await Effect.runPromiseExit(
      updateKycDocumentTypeRouteProgram(
        contextWithJson({ isSafetyGate: true }),
        new Headers(),
        'document-type-1'
      ).pipe(
        Effect.provide(
          makeLayer({
            types: [
              documentType(),
              documentType({ id: 'gate-1', name: 'Vulnerable Sector Check', isSafetyGate: true })
            ]
          })
        )
      )
    );
    expect(getFailure(exit)._tag).toBe('KycDocumentTypeConflictError');
  });

  it('lets the current gate keep its flag through an unrelated update', async () => {
    // The gate excludes itself from the clash check — otherwise renaming it
    // would be refused for conflicting with itself.
    const updated = await Effect.runPromise(
      updateKycDocumentTypeRouteProgram(
        contextWithJson({ name: 'Vulnerable Sector Check (renamed)' }),
        new Headers(),
        'document-type-1'
      ).pipe(Effect.provide(makeLayer({ type: documentType({ isSafetyGate: true }) })))
    );
    expect(updated).toMatchObject({
      isSafetyGate: true,
      name: 'Vulnerable Sector Check (renamed)'
    });
  });

  it('rejects a Credibled check type outside the catalogue', async () => {
    const exit = await Effect.runPromiseExit(
      createKycDocumentTypeRouteProgram(
        contextWithJson({
          name: 'Vulnerable sector check',
          isOptional: false,
          requiresExpiryDate: true,
          // Credibled offers no vulnerable-sector product, so no value can be
          // saved for one — the catalogue union is the guard.
          credibledCheckTypeValue: 'request_vulnerable_sector_check'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({})))
    );
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it('rejects document type writes without permission', async () => {
    const exit = await Effect.runPromise(
      createKycDocumentTypeRouteProgram(
        contextWithJson({ name: 'ID', isOptional: false, requiresExpiryDate: false }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ hasPermission: false })), Effect.exit)
    );

    expect(getFailure(exit)._tag).toBe('ForbiddenError');
  });

  it('updates and soft-deletes document types', async () => {
    const updates: Array<KycDocumentTypeUpdateInput> = [];
    const updated = await Effect.runPromise(
      updateKycDocumentTypeRouteProgram(
        contextWithJson({ isOptional: true }),
        new Headers(),
        'document-type-1'
      ).pipe(Effect.provide(makeLayer({ onUpdateType: (input) => updates.push(input) })))
    );
    const deleted = await Effect.runPromise(
      deleteKycDocumentTypeRouteProgram(new Headers(), 'document-type-1').pipe(
        Effect.provide(makeLayer())
      )
    );

    expect(updated.isOptional).toBe(true);
    expect(updates).toEqual([{ isOptional: true }]);
    expect(deleted.deletedAt).toBe('2026-06-13T00:00:00.000Z');
  });

  it('submits a required KYC document with expiry', async () => {
    const submitted: Array<KycDocumentSubmitInput> = [];
    const result = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'id.pdf',
          fileKey: 'users/provider-1/kyc/document-type-1/id.pdf',
          expiryDate: '2027-06-12T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ onSubmit: (input) => submitted.push(input) })))
    );

    expect(result).toMatchObject({
      documentTypeId: 'document-type-1',
      filename: 'id.pdf',
      status: 'submitted'
    });
    expect(submitted[0]).toMatchObject({
      userId: 'provider-1',
      documentTypeId: 'document-type-1',
      fileKey: 'users/provider-1/kyc/document-type-1/id.pdf',
      uploadedBy: 'provider-1'
    });
  });

  it('records the impersonating admin as the uploader, for the applicant, awaiting review', async () => {
    const submitted: Array<KycDocumentSubmitInput> = [];
    const reviews: Array<string> = [];
    const result = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'id.pdf',
          fileKey: 'users/provider-1/kyc/document-type-1/id.pdf',
          expiryDate: '2027-06-12T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(
        Effect.provide(
          makeLayer({
            impersonatedBy: 'admin-1',
            onSubmit: (input) => submitted.push(input),
            onReview: (id) => reviews.push(id)
          })
        )
      )
    );

    expect(submitted[0]).toMatchObject({ userId: 'provider-1', uploadedBy: 'admin-1' });
    // Uploading never approves: the admin still reviews it as its own step.
    expect(result.status).toBe('submitted');
    expect(reviews).toEqual([]);
  });

  it('rejects missing required expiry and foreign file keys', async () => {
    const missingExpiry = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'id.pdf',
          fileKey: 'users/provider-1/kyc/document-type-1/id.pdf'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer()), Effect.exit)
    );
    const foreignKey = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'id.pdf',
          fileKey: 'users/other/kyc/document-type-1/id.pdf',
          expiryDate: '2027-06-12T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer()), Effect.exit)
    );

    expect(getFailure(missingExpiry)._tag).toBe('KycValidationError');
    expect(getFailure(foreignKey)._tag).toBe('KycValidationError');
  });

  it('lets a family submit a document of a family type', async () => {
    const submitted: Array<KycDocumentSubmitInput> = [];
    await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'a.pdf',
          fileKey: 'users/family-1/a.pdf',
          expiryDate: '2030-01-01T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(
        Effect.provide(
          makeLayer({
            user: user({ id: 'family-1', role: 'family' }),
            type: documentType({ appliesToRole: 'family' }),
            onSubmit: (input) => submitted.push(input)
          })
        )
      )
    );
    expect(submitted[0]).toMatchObject({ userId: 'family-1', documentTypeId: 'document-type-1' });
  });

  it('rejects family users submitting service-provider KYC docs', async () => {
    const exit = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'id.pdf',
          fileKey: 'users/provider-1/kyc/document-type-1/id.pdf',
          expiryDate: '2027-06-12T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ user: user({ role: 'family' }) })), Effect.exit)
    );

    expect(getFailure(exit)._tag).toBe('KycValidationError');
  });

  it('updates admin KYC document expiry and rejects null when required', async () => {
    const updated = await Effect.runPromise(
      updateAdminKycDocumentRouteProgram(
        contextWithJson({ expiryDate: '2027-07-01T00:00:00.000Z' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer()))
    );
    const nullExpiry = await Effect.runPromise(
      updateAdminKycDocumentRouteProgram(
        contextWithJson({ expiryDate: null }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer()), Effect.exit)
    );

    expect(updated.expiryDate).toBe('2027-07-01T00:00:00.000Z');
    expect(getFailure(nullExpiry)._tag).toBe('KycValidationError');
  });

  it('forbids applicants (kycDocument write only) from changing any document expiry', async () => {
    for (const [role, grantedBy] of [
      ['family', familyRole],
      ['service-provider', spRole]
    ] as const) {
      const exit = await Effect.runPromise(
        updateAdminKycDocumentRouteProgram(
          contextWithJson({ expiryDate: '2027-07-01T00:00:00.000Z' }),
          new Headers(),
          'kyc-document-1'
        ).pipe(Effect.provide(makeLayer({ user: user({ role }), grantedBy })), Effect.exit)
      );
      expect(getFailure(exit)._tag).toBe('ForbiddenError');
    }
  });

  it('lets an admin (kycDocument review) change a document expiry', async () => {
    const updated = await Effect.runPromise(
      updateAdminKycDocumentRouteProgram(
        contextWithJson({ expiryDate: '2027-07-01T00:00:00.000Z' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer({ user: user({ role: 'admin' }), grantedBy: adminRole })))
    );
    expect(updated.expiryDate).toBe('2027-07-01T00:00:00.000Z');
  });

  it('translates missing KYC records and repo failures', async () => {
    const missingType = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'missing',
          filename: 'id.pdf',
          fileKey: 'users/provider-1/kyc/missing/id.pdf',
          expiryDate: '2027-06-12T00:00:00.000Z'
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ type: null })), Effect.exit)
    );
    const repoFailure = await Effect.runPromise(
      createKycDocumentTypeRouteProgram(
        contextWithJson({ name: 'ID', isOptional: false, requiresExpiryDate: false }),
        new Headers()
      ).pipe(
        Effect.provide(makeLayer({ createTypeError: new SqlError({ message: 'db down' }) })),
        Effect.exit
      )
    );

    expect(getFailure(missingType)._tag).toBe('KycNotFoundError');
    expect(getFailure(repoFailure)._tag).toBe('KycRepoError');
  });
});

describe('admin per-document review (UAT #27)', () => {
  const admin = user({ id: 'admin-1', role: 'admin' });

  it('approves a document and records reviewer and time', async () => {
    const reviews: Array<{ id: string; status: string; reviewedBy: string }> = [];
    const reconciled: Array<string> = [];
    const result = await Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'approve' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(
        Effect.provide(
          makeLayer({
            user: admin,
            reconciled,
            onReview: (id, input) => reviews.push({ id, ...input })
          })
        )
      )
    );
    expect(reviews[0]).toMatchObject({
      id: 'kyc-document-1',
      status: 'approved',
      reviewedBy: 'admin-1'
    });
    expect(result).toMatchObject({
      status: 'approved',
      reviewedBy: 'admin-1',
      reviewedAt: '2026-06-14T00:00:00.000Z'
    });
    // A helper credential can unlock a gated service: re-index the helper.
    expect(reconciled).toEqual(['provider-1']);
  });

  it('rejects with a reason and refuses a rejection without one', async () => {
    const rejected = await Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'reject', reason: 'The photo is unreadable.' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer({ user: admin })))
    );
    expect(rejected).toMatchObject({ status: 'rejected', reason: 'The photo is unreadable.' });

    const exit = await Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'reject' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer({ user: admin })), Effect.exit)
    );
    expect(getFailure(exit)._tag).toBe('KycValidationError');
  });

  it('revokes an already approved document with a reason and re-indexes the helper (R9)', async () => {
    const reviews: Array<{ id: string; status: string }> = [];
    const reconciled: Array<string> = [];
    const revoked = await Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'reject', reason: 'Certificate was withdrawn.' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(
        Effect.provide(
          makeLayer({
            user: admin,
            document: kycDocument({ status: 'approved' }),
            reconciled,
            onReview: (id, input) => reviews.push({ id, ...input })
          })
        )
      )
    );
    expect(reviews[0]).toMatchObject({ id: 'kyc-document-1', status: 'rejected' });
    expect(revoked).toMatchObject({ status: 'rejected', reason: 'Certificate was withdrawn.' });
    expect(reconciled).toEqual(['provider-1']);
  });

  it('rejects invalid input and unknown documents', async () => {
    const invalid = await Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'maybe' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer({ user: admin })), Effect.exit)
    );
    expect(getFailure(invalid)._tag).toBe('RequestValidationError');

    const missing = await Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'approve' }),
        new Headers(),
        'nope'
      ).pipe(Effect.provide(makeLayer({ user: admin })), Effect.exit)
    );
    expect(getFailure(missing)).toMatchObject({ _tag: 'KycNotFoundError', entity: 'document' });
  });

  it('is denied to applicants, who lack kycDocument review', async () => {
    for (const role of [spRole, familyRole]) {
      const exit = await Effect.runPromise(
        reviewAdminKycDocumentRouteProgram(
          contextWithJson({ decision: 'approve' }),
          new Headers(),
          'kyc-document-1'
        ).pipe(Effect.provide(makeLayer({ grantedBy: role })), Effect.exit)
      );
      expect(getFailure(exit)._tag).toBe('ForbiddenError');
    }
    const allowed = await Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'approve' }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer({ user: admin, grantedBy: adminRole })))
    );
    expect(allowed.status).toBe('approved');
  });
});

describe('asking for a rejected document again', () => {
  const admin = user({ id: 'admin-1', role: 'admin' });
  const reject = (
    body: Record<string, unknown>,
    options: NonNullable<Parameters<typeof makeLayer>[0]> = {}
  ) =>
    Effect.runPromise(
      reviewAdminKycDocumentRouteProgram(
        contextWithJson({ decision: 'reject', ...body }),
        new Headers(),
        'kyc-document-1'
      ).pipe(Effect.provide(makeLayer({ user: admin, applicant: user(), ...options })))
    );

  it('mails the applicant in their language, with the reason picked', async () => {
    const rejectionMails: Array<DocumentRejectedMail> = [];
    const reviews: Array<unknown> = [];
    await reject(
      { reasonCode: 'unreadable' },
      { rejectionMails, onReview: (_id, input) => reviews.push(input) }
    );
    expect(rejectionMails).toHaveLength(1);
    expect(rejectionMails[0]).toMatchObject({
      email: 'provider@example.com',
      role: 'service-provider',
      documentName: 'Government ID',
      code: 'unreadable',
      locale: 'fr'
    });
    // Stored in English too, for everything that reads `reason`.
    expect(reviews[0]).toMatchObject({
      reasonCode: 'unreadable',
      reason: expect.stringContaining('blurry or cut off')
    });
  });

  it('needs the admin’s own words for "other", and knows its codes', async () => {
    await expect(reject({ reasonCode: 'other' })).rejects.toThrow();
    await expect(reject({ reasonCode: 'because', reason: 'x' })).rejects.toThrow();
    const rejectionMails: Array<DocumentRejectedMail> = [];
    await reject({ reasonCode: 'other', reason: ' Page 2 is missing. ' }, { rejectionMails });
    expect(rejectionMails[0]).toMatchObject({ code: 'other', reason: 'Page 2 is missing.' });
  });

  it('does not mail twice, about a fetched document, or a banned applicant', async () => {
    const rejectionMails: Array<DocumentRejectedMail> = [];
    const body = { reasonCode: 'expired' };
    await reject(body, { rejectionMails, document: kycDocument({ status: 'rejected' }) });
    await reject(body, { rejectionMails, document: kycDocument({ source: 'credibled' }) });
    await reject(body, { rejectionMails, applicant: user({ banned: true }) });
    expect(rejectionMails).toEqual([]);
  });

  it('keeps the decision when the mail fails', async () => {
    await expect(reject({ reasonCode: 'expired' }, { mailFails: true })).resolves.toMatchObject({
      status: 'rejected'
    });
  });
});

describe('document issue date (UAT #31)', () => {
  const body = {
    documentTypeId: 'document-type-1',
    filename: 'government-id.pdf',
    fileKey: 'users/provider-1/kyc/document-type-1/government-id.pdf',
    expiryDate: '2030-01-15'
  };

  it('stores the issue date as a plain date', async () => {
    const submitted: Array<KycDocumentSubmitInput> = [];
    await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({ ...body, issuedOn: '2024-03-01' }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ onSubmit: (input) => submitted.push(input) })))
    );
    expect(submitted[0]?.issuedOn).toBe('2024-03-01');
  });

  it('refuses an issue date in the future or that does not exist', async () => {
    for (const issuedOn of ['2999-01-01', '2024-02-31']) {
      const exit = await Effect.runPromise(
        submitKycDocumentRouteProgram(contextWithJson({ ...body, issuedOn }), new Headers()).pipe(
          Effect.provide(makeLayer()),
          Effect.exit
        )
      );
      expect(getFailure(exit)._tag).toBe('KycValidationError');
    }
  });
});

/** YYYY-MM-DD, `months` months before today (UTC). */
const monthsAgo = (months: number) => {
  const at = new Date();
  at.setUTCDate(1);
  at.setUTCMonth(at.getUTCMonth() - months);
  return at.toISOString().slice(0, 10);
};

const criminalCheck = documentType({
  id: 'criminal-type',
  name: 'Enhanced Canadian Criminal Record Check',
  requiresExpiryDate: false,
  credibledCheckTypeValue: 'request_enhanced_criminal_record_check',
  credibledCostCents: 5500
});

describe('uploading a criminal record check you already hold', () => {
  const body = {
    documentTypeId: 'criminal-type',
    filename: 'check.pdf',
    fileKey: 'users/provider-1/kyc/criminal-type/check.pdf'
  };

  it('needs the issue date, since the check prints no expiry', async () => {
    const exit = await Effect.runPromise(
      submitKycDocumentRouteProgram(contextWithJson(body), new Headers()).pipe(
        Effect.provide(makeLayer({ type: criminalCheck })),
        Effect.exit
      )
    );
    expect(getFailure(exit)).toMatchObject({
      _tag: 'KycValidationError',
      message: 'Enter the date the check was issued.'
    });
  });

  it('refuses a check issued longer ago than the validity window', async () => {
    const exit = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({ ...body, issuedOn: monthsAgo(13) }),
        new Headers()
      ).pipe(Effect.provide(makeLayer({ type: criminalCheck })), Effect.exit)
    );
    expect(getFailure(exit)).toMatchObject({
      _tag: 'KycValidationError',
      message:
        'A criminal record check is valid for 12 months from its issue date — this one has lapsed.'
    });
  });

  it('accepts a recent check and dates its expiry from the issue date', async () => {
    const submitted: Array<KycDocumentSubmitInput> = [];
    const issuedOn = monthsAgo(2);
    await Effect.runPromise(
      submitKycDocumentRouteProgram(contextWithJson({ ...body, issuedOn }), new Headers()).pipe(
        Effect.provide(
          makeLayer({ type: criminalCheck, onSubmit: (input) => submitted.push(input) })
        )
      )
    );
    const expected = new Date(`${issuedOn}T00:00:00.000Z`);
    expected.setUTCMonth(expected.getUTCMonth() + 12);
    expect(submitted[0]).toMatchObject({ issuedOn, expiryDate: expected });
  });

  it('is accepted while a paid Credibled order for it is still open, and leaves that order alone', async () => {
    const removed: Array<string> = [];
    const submitted: Array<KycDocumentSubmitInput> = [];
    await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({ ...body, issuedOn: monthsAgo(1) }),
        new Headers()
      ).pipe(
        Effect.provide(
          makeLayer({
            type: criminalCheck,
            openOrder: { id: 'order-1', status: 'in_progress' },
            orderItems: [{ id: 'item-1', documentTypeId: 'criminal-type' }],
            onRemoveItem: (id) => removed.push(id),
            onSubmit: (input) => submitted.push(input)
          })
        )
      )
    );
    expect(submitted).toHaveLength(1);
    expect(removed).toEqual([]);
  });
});

const firstAid = documentType({
  id: 'first-aid-type',
  name: 'First Aid Certification',
  requiresExpiryDate: true,
  validityMonths: 36
});

describe('First Aid: the expiry is worked out from the issue date', () => {
  const body = {
    documentTypeId: 'first-aid-type',
    filename: 'first-aid.pdf',
    fileKey: 'users/provider-1/kyc/first-aid-type/first-aid.pdf'
  };
  const submit = async (extra: Record<string, unknown>) => {
    const submitted: Array<KycDocumentSubmitInput> = [];
    const exit = await Effect.runPromise(
      submitKycDocumentRouteProgram(contextWithJson({ ...body, ...extra }), new Headers()).pipe(
        Effect.provide(makeLayer({ type: firstAid, onSubmit: (input) => submitted.push(input) })),
        Effect.exit
      )
    );
    return { exit, submitted };
  };

  it('accepts only the issue date and sets the expiry 3 years later', async () => {
    const issuedOn = monthsAgo(2);
    const { submitted } = await submit({ issuedOn });
    const expected = new Date(`${issuedOn}T00:00:00.000Z`);
    expected.setUTCMonth(expected.getUTCMonth() + 36);
    expect(submitted[0]).toMatchObject({ issuedOn, expiryDate: expected });
  });

  it('keeps the expiry printed on the card when one is given', async () => {
    const printed = monthsAgo(-12);
    const { submitted } = await submit({ issuedOn: monthsAgo(2), expiryDate: printed });
    expect(submitted[0]?.expiryDate).toEqual(new Date(printed));
  });

  it('refuses a typed expiry beyond 3 years from the issue date', async () => {
    const { exit, submitted } = await submit({ issuedOn: monthsAgo(2), expiryDate: monthsAgo(-36) });
    expect(getFailure(exit)).toMatchObject({ _tag: 'KycValidationError' });
    expect(submitted).toHaveLength(0);
  });

  it('refuses an expiry absurdly far in the future', async () => {
    const { exit, submitted } = await submit({ expiryDate: '2206-01-15' });
    expect(getFailure(exit)).toMatchObject({
      _tag: 'KycValidationError',
      message: 'Expiry date is too far in the future.'
    });
    expect(submitted).toHaveLength(0);
  });

  it('refuses a certificate whose 3 years are up', async () => {
    const { exit, submitted } = await submit({ issuedOn: monthsAgo(37) });
    expect(getFailure(exit)).toMatchObject({
      _tag: 'KycValidationError',
      message: 'The document has already expired — submit a current one.'
    });
    expect(submitted).toEqual([]);
  });

  it('still needs one of the two dates', async () => {
    const { exit } = await submit({});
    expect(getFailure(exit)).toMatchObject({ message: 'Expiry date is required.' });
  });

  it('leaves a document without its own validity needing the typed expiry', async () => {
    const exit = await Effect.runPromise(
      submitKycDocumentRouteProgram(
        contextWithJson({
          documentTypeId: 'document-type-1',
          filename: 'id.pdf',
          fileKey: 'users/provider-1/kyc/document-type-1/id.pdf',
          issuedOn: monthsAgo(2)
        }),
        new Headers()
      ).pipe(Effect.provide(makeLayer()), Effect.exit)
    );
    expect(getFailure(exit)).toMatchObject({ message: 'Expiry date is required.' });
  });
});

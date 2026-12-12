import {
  isKycDocumentExpired,
  KycDocumentRepo,
  KycDocumentTypeRepo,
  SafetyVerificationRepo,
  ServiceOfferedRepo,
  UserProfileRepo,
  type KycDocument,
  type KycDocumentType,
  type SafetyVerification,
  type SafetyVerificationRole,
  type UserProfile
} from '@repo/db';
import { normaliseProvince } from '@repo/billing/pricing';
import { documentValidityMonths, isCriminalRecordCheck } from './kyc-document-validity';
import { presentedStatus, toDateOnly } from './safety-verification';
import { Effect } from 'effect';

// Shared assembly of an applicant's document checklist (active types for their
// role merged with submitted documents) and the advisory warnings derived from
// it. Used by both onboarding endpoints, both admin approval-request views and
// the safety-verification endpoint, so the surfaces can't drift apart.
//
// The role is a parameter rather than a constant: document types have always
// carried `appliesToRole`, but the checklist used to hard-filter to
// service-provider, which made families impossible to screen.

/**
 * The safety-gate type reads its status from the verification record, not
 * from kyc_documents — that record is the single source of truth for whether
 * the applicant is cleared, so the checklist must not show a second,
 * independent answer beside it.
 */
const safetyVerificationChecklistStatus = (
  verification: SafetyVerification | null,
  today: string
) => {
  if (!verification) {
    return 'missing' as const;
  }
  switch (presentedStatus(verification, today)) {
    case 'review_required':
      return 'submitted' as const;
    case 'verified':
      return 'approved' as const;
    case 'rejected':
      return 'rejected' as const;
    // Expired means there is nothing decided to show — the applicant owes us
    // fresh evidence. (An order still in flight has no verdict row at all.)
    default:
      return 'missing' as const;
  }
};

/**
 * An approved document past its expiry date presents as expired (R9): it no
 * longer satisfies the requirement, and the applicant owes a fresh one.
 * Applied at read time, so nothing has to sweep the stored status first.
 */
const documentChecklistStatus = (document: KycDocument, now: Date = new Date()) =>
  document.status === 'approved' && isKycDocumentExpired(document, now)
    ? ('expired' as const)
    : document.status;

/** Where an applicant is screened: the country they live in (Canada when the
 * profile doesn't say), its province, and countries lived in recently. */
export type CheckScope = {
  country: string;
  province: string | null;
  livedAbroad: ReadonlyArray<string>;
};

const countryNames: Record<string, string> = {
  canada: 'CA',
  can: 'CA',
  usa: 'US',
  'united states': 'US',
  'united states of america': 'US',
  uk: 'GB',
  'united kingdom': 'GB',
  switzerland: 'CH',
  'new zealand': 'NZ',
  australia: 'AU'
};

export const countryCodeOf = (country: string | null | undefined): string => {
  const value = country?.trim() ?? '';
  if (value === '') return 'CA';
  return countryNames[value.toLowerCase()] ?? value.toUpperCase();
};

export const checkScopeOf = (
  profile: Pick<UserProfile, 'country' | 'stateProvince' | 'livedAbroadCountries'> | null
): CheckScope => ({
  country: countryCodeOf(profile?.country),
  province: normaliseProvince(profile?.stateProvince, profile?.country),
  livedAbroad: profile?.livedAbroadCountries ?? []
});

/**
 * Whether a check is offered to an applicant. A REQUIRED check is always
 * offered, wherever the applicant lives (a family visiting from abroad is
 * screened like anyone else). Optional ones are scoped: unscoped types apply
 * everywhere; a country's own checks apply to residents (narrowed by
 * province, e.g. SOQUIJ to Quebec) and to anyone who said they lived there;
 * '*' (a generic international check) to anyone who lived abroad at all.
 */
export const checkAppliesTo = (
  type: Pick<KycDocumentType, 'isOptional' | 'countryCode' | 'provinceCode'>,
  scope: CheckScope
): boolean => {
  if (!type.isOptional || !type.countryCode) return true;
  if (type.countryCode === '*') return scope.livedAbroad.length > 0;
  if (type.countryCode === scope.country) {
    return !type.provinceCode || type.provinceCode === scope.province;
  }
  return scope.livedAbroad.includes(type.countryCode);
};

/**
 * Countries the "lived abroad" question can offer: those with an OPTIONAL
 * check of their own (a required check is shown anyway, so naming its
 * country would change nothing), plus OTHER when a generic international one
 * exists. Never the country the applicant lives in.
 */
export const abroadCountryOptionsFor = (
  types: ReadonlyArray<Pick<KycDocumentType, 'appliesToRole' | 'isOptional' | 'countryCode'>>,
  role: SafetyVerificationRole,
  scope: Pick<CheckScope, 'country'>
): Array<string> =>
  [
    ...new Set(
      types
        .filter(
          (type) =>
            type.appliesToRole === role &&
            type.isOptional &&
            !!type.countryCode &&
            type.countryCode !== scope.country
        )
        .map((type) => (type.countryCode === '*' ? 'OTHER' : (type.countryCode as string)))
    )
  ].sort();

export const buildDocumentChecklist = (
  types: Array<KycDocumentType>,
  docs: Array<KycDocument>,
  role: SafetyVerificationRole,
  verification: SafetyVerification | null = null,
  validityMonths = 12,
  scope: CheckScope | null = null,
  rejectedVerification: SafetyVerification | null = null
) => {
  const docsByTypeId = new Map(docs.map((doc) => [doc.documentTypeId, doc]));
  const today = toDateOnly(new Date());

  return (
    types
      .filter((type) => type.appliesToRole === role)
      // Out-of-scope checks are hidden, unless something is already on file
      // for them — evidence never disappears from the record.
      .filter((type) => scope === null || checkAppliesTo(type, scope) || docsByTypeId.has(type.id))
      .map((type) => {
        const isSafetyGate = type.isSafetyGate;
        // For the gate type the "document" is the one attached to the
        // verification record, so both the status and the file come from there.
        const uploaded =
          isSafetyGate && verification?.route === 'uploaded_document' ? verification : null;
        const document = isSafetyGate ? null : (docsByTypeId.get(type.id) ?? null);

        return {
          documentTypeId: type.id,
          name: type.name,
          isOptional: type.isOptional,
          requiresExpiryDate: type.requiresExpiryDate,
          credibledCheckTypeValue: type.credibledCheckTypeValue,
          // Derived, never stored: a type is fetchable exactly when it carries a
          // Credibled check type, so the flag can't drift from the mapping.
          isFetchable: type.credibledCheckTypeValue !== null,
          isSafetyGate,
          // A criminal record check carries no expiry of its own: an upload
          // needs its issue date and must fall inside this many months of it.
          validForMonths: isCriminalRecordCheck(type) ? validityMonths : null,
          // When set, the expiry is worked out as the issue date plus this
          // many months, so the upload form asks only for the issue date.
          expiresAfterMonths:
            isSafetyGate || isCriminalRecordCheck(type) ? validityMonths : type.validityMonths,
          status: isSafetyGate
            ? safetyVerificationChecklistStatus(verification, today)
            : document
              ? documentChecklistStatus(document)
              : ('missing' as const),
          // Why the last safety check was refused. A refused one leaves
          // the gate 'missing'; this only tells the applicant why.
          previousRejection:
            isSafetyGate && rejectedVerification
              ? {
                  reason: rejectedVerification.decisionReason,
                  reasonCode: rejectedVerification.decisionReasonCode,
                  validForMonths: validityMonths
                }
              : null,
          document: uploaded
            ? {
                id: uploaded.id,
                filename: uploaded.filename,
                expiryDate: uploaded.expiresOn,
                reason: uploaded.decisionReason,
                reasonCode: uploaded.decisionReasonCode,
                source: 'upload' as const,
                submittedAt: uploaded.createdAt.toISOString()
              }
            : document
              ? {
                  id: document.id,
                  filename: document.filename,
                  expiryDate: document.expiryDate?.toISOString() ?? null,
                  reason: document.reason,
                  reasonCode: document.reasonCode,
                  // A fetched document has no file to show; the UI labels it
                  // instead of rendering an empty filename.
                  source: document.source,
                  submittedAt: document.createdAt.toISOString()
                }
              : null
        };
      })
  );
};

export type DocumentChecklistEntry = ReturnType<typeof buildDocumentChecklist>[number];

// `missingServicesOffered` only means anything for helpers — families list
// services *needed*, which is a different table and not part of approval.
export const checklistWarnings = (
  checklist: Array<DocumentChecklistEntry>,
  servicesCount: number,
  role: SafetyVerificationRole = 'service-provider'
) => ({
  missingRequiredDocuments: checklist
    .filter(
      (entry) => !entry.isOptional && (entry.status === 'missing' || entry.status === 'expired')
    )
    .map((entry) => ({ documentTypeId: entry.documentTypeId, name: entry.name })),
  missingServicesOffered: role === 'service-provider' && servicesCount === 0
});

export const loadChecklist = (userId: string, role: SafetyVerificationRole) =>
  Effect.gen(function* () {
    const typeRepo = yield* KycDocumentTypeRepo;
    const types = yield* typeRepo.listActive();

    return yield* loadChecklistWithTypes(types, role)(userId);
  });

// Variant for callers that iterate many applicants: fetch the type list once
// and reuse it per user.
export const loadChecklistWithTypes =
  (types: Array<KycDocumentType>, role: SafetyVerificationRole) =>
  (
    userId: string,
    /** The profile, when the caller has already read it. */
    knownProfile?: Pick<UserProfile, 'country' | 'stateProvince' | 'livedAbroadCountries'>
  ) =>
    Effect.gen(function* () {
      const docRepo = yield* KycDocumentRepo;
      const serviceRepo = yield* ServiceOfferedRepo;
      const safetyRepo = yield* SafetyVerificationRepo;
      const profileRepo = yield* UserProfileRepo;
      const [docs, services, verification, profile] = yield* Effect.all(
        [
          docRepo.findByUserId(userId),
          serviceRepo.listByUserId(userId),
          safetyRepo.findLive(userId, role),
          knownProfile
            ? Effect.succeed(knownProfile)
            : profileRepo
                .findByUserId(userId)
                .pipe(Effect.catchTag('DBNotFoundError', () => Effect.succeed(null)))
        ],
        { concurrency: 'unbounded' }
      );
      const latest = verification
        ? null
        : ((yield* safetyRepo.listByUser(userId)).find((entry) => entry.role === role) ?? null);
      const validityMonths = yield* documentValidityMonths;
      const scope = checkScopeOf(profile);
      const checklist = buildDocumentChecklist(
        types,
        docs,
        role,
        verification,
        validityMonths,
        scope,
        latest?.status === 'rejected' ? latest : null
      );

      const abroadCountryOptions = abroadCountryOptionsFor(types, role, scope);

      return {
        checklist,
        screening: {
          // Where the applicant lives (ISO code), so the question can ask
          // about time spent outside it rather than outside Canada.
          country: scope.country,
          livedAbroadCountries: profile?.livedAbroadCountries ?? null,
          abroadCountryOptions
        },
        services,
        warnings: checklistWarnings(checklist, services.length, role)
      };
    });

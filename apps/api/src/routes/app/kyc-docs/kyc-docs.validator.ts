import { credibledCheckTypeValues } from '@repo/credibled';
import { documentRejectionCodes } from '@repo/mail';
import { Schema } from 'effect';
import { validateInput } from '@/api/lib/schema-validator';

const kycDocTypeValidationError = {
  code: 'INVALID_KYC_DOCUMENT_TYPE_INPUT',
  message: 'KYC document type input contains invalid or unsupported fields.'
} as const;

const kycDocValidationError = {
  code: 'INVALID_KYC_DOCUMENT_INPUT',
  message: 'KYC document input contains invalid or unsupported fields.'
} as const;

const trimmedNonEmptyString = Schema.Trim.pipe(Schema.nonEmptyString());

export const kycDocumentTypeCreateSchema = Schema.Struct({
  name: trimmedNonEmptyString.pipe(Schema.maxLength(120)),
  // Both applicant roles have a checklist; admins are never asked for documents.
  appliesToRole: Schema.optional(Schema.Literal('service-provider', 'family')),
  isOptional: Schema.Boolean,
  requiresExpiryDate: Schema.Boolean,
  // Months the document stays valid after its issue date; the expiry is then
  // worked out from the issue date. Null = the applicant types the expiry.
  validityMonths: Schema.optional(
    Schema.NullOr(Schema.Number.pipe(Schema.int(), Schema.between(1, 120)))
  ),
  // Null means upload-only. Constraining to the known catalogue stops an
  // admin saving a value the API would later reject at order time.
  credibledCheckTypeValue: Schema.optional(
    Schema.NullOr(Schema.Literal(...credibledCheckTypeValues))
  ),
  // Pre-tax price in cents. Credibled publishes no pricing, so an admin sets
  // it; capped well above any plausible check to catch a stray extra digit.
  credibledCostCents: Schema.optional(
    Schema.NullOr(Schema.Number.pipe(Schema.int(), Schema.between(0, 500_000)))
  ),
  // This type is the safety gate for its role. At most one per role — the
  // handler refuses a second, and the database enforces it underneath.
  isSafetyGate: Schema.optional(Schema.Boolean),
  // Where an optional check is offered: an ISO country (or '*' for a generic
  // international check), narrowed by province. Null = everywhere.
  countryCode: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.pattern(/^([A-Z]{2}|[*])$/)))
  ),
  provinceCode: Schema.optional(Schema.NullOr(Schema.String.pipe(Schema.pattern(/^[A-Z]{2}$/))))
});

export const kycDocumentTypeUpdateSchema = Schema.partial(kycDocumentTypeCreateSchema);

export const kycDocumentSubmitSchema = Schema.Struct({
  documentTypeId: trimmedNonEmptyString,
  filename: trimmedNonEmptyString.pipe(Schema.maxLength(255)),
  fileKey: trimmedNonEmptyString,
  expiryDate: Schema.optional(Schema.NullOr(trimmedNonEmptyString)),
  // Date-only, as printed on the document (UAT #31).
  issuedOn: Schema.optional(Schema.NullOr(Schema.Trim.pipe(Schema.pattern(/^\d{4}-\d{2}-\d{2}$/))))
});

/** An admin's decision on one submitted document (UAT #27). */
export const kycDocumentReviewSchema = Schema.Struct({
  decision: Schema.Literal('approve', 'reject'),
  // One of the ready-made reasons; `other` (or none) needs the admin's own words.
  reasonCode: Schema.optional(Schema.NullOr(Schema.Literal(...documentRejectionCodes))),
  reason: Schema.optional(Schema.NullOr(Schema.Trim.pipe(Schema.maxLength(500))))
});

export const kycDocumentExpiryUpdateSchema = Schema.Struct({
  expiryDate: Schema.NullOr(trimmedNonEmptyString)
});

export type KycDocumentTypeCreateInput = Schema.Schema.Type<typeof kycDocumentTypeCreateSchema>;
export type KycDocumentTypeUpdateInput = Schema.Schema.Type<typeof kycDocumentTypeUpdateSchema>;
export type KycDocumentSubmitInput = Schema.Schema.Type<typeof kycDocumentSubmitSchema>;
export type KycDocumentExpiryUpdateInput = Schema.Schema.Type<typeof kycDocumentExpiryUpdateSchema>;

export const validateKycDocumentTypeCreateInput = validateInput(
  kycDocumentTypeCreateSchema,
  kycDocTypeValidationError
);
export const validateKycDocumentTypeUpdateInput = validateInput(
  kycDocumentTypeUpdateSchema,
  kycDocTypeValidationError
);
export const validateKycDocumentSubmitInput = validateInput(
  kycDocumentSubmitSchema,
  kycDocValidationError
);
export const validateKycDocumentExpiryUpdateInput = validateInput(
  kycDocumentExpiryUpdateSchema,
  kycDocValidationError
);
export const validateKycDocumentReviewInput = validateInput(
  kycDocumentReviewSchema,
  kycDocValidationError
);
export const kycDocTypeJsonError = kycDocTypeValidationError;
export const kycDocJsonError = kycDocValidationError;

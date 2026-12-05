import { credibledCheckTypeValues } from '@repo/credibled';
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
  isSafetyGate: Schema.optional(Schema.Boolean)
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
  reason: Schema.optional(Schema.NullOr(Schema.Trim.pipe(Schema.maxLength(500))))
});

export const kycDocumentExpiryUpdateSchema = Schema.Struct({
  expiryDate: Schema.NullOr(trimmedNonEmptyString)
});

/** An admin asking where to put a file they are attaching for an applicant.
 * Same file rules as the applicant's own presign. */
export const adminKycUploadUrlSchema = Schema.Struct({
  userId: trimmedNonEmptyString.pipe(Schema.maxLength(64)),
  documentTypeId: trimmedNonEmptyString.pipe(Schema.maxLength(64)),
  fileName: trimmedNonEmptyString.pipe(Schema.maxLength(255)),
  contentType: trimmedNonEmptyString.pipe(Schema.maxLength(120)),
  sizeBytes: Schema.Number.pipe(Schema.int(), Schema.positive())
});

/** An admin attaching a document they hold (e.g. a report downloaded from
 * Credibled) on an applicant's behalf. It is recorded as approved by them. */
export const adminKycAttachSchema = Schema.Struct({
  ...kycDocumentSubmitSchema.fields,
  userId: trimmedNonEmptyString.pipe(Schema.maxLength(64))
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
export const validateAdminKycUploadUrlInput = validateInput(
  adminKycUploadUrlSchema,
  kycDocValidationError
);
export const validateAdminKycAttachInput = validateInput(
  adminKycAttachSchema,
  kycDocValidationError
);
export const kycDocTypeJsonError = kycDocTypeValidationError;
export const kycDocJsonError = kycDocValidationError;

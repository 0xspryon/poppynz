import { Schema } from 'effect';
import { validateInput } from '@/api/lib/schema-validator';

const approvalValidationError = {
  code: 'INVALID_APPROVAL_INPUT',
  message: 'Approval request contains invalid or unsupported fields.'
} as const;

const trimmedNonEmptyString = Schema.Trim.pipe(Schema.nonEmptyString());

const approvalExpirySchema = trimmedNonEmptyString.pipe(
  Schema.transform(Schema.DateFromSelf, {
    decode: (value) => new Date(value),
    encode: (value) => value.toISOString()
  }),
  Schema.filter((date) => {
    if (Number.isNaN(date.getTime()) || date <= new Date()) {
      return {
        path: ['expiresAt'],
        message: 'Approval expiry date must be a valid future date.'
      };
    }
  })
);

export const approvalCreateInputSchema = Schema.Struct({
  userId: trimmedNonEmptyString,
  approvalRequestId: trimmedNonEmptyString,
  expiresAt: approvalExpirySchema,
  /** Required when approving with a Credibled order open, or on an attested
   * criminal record check; recorded in the safety audit log. */
  reason: Schema.optional(trimmedNonEmptyString.pipe(Schema.maxLength(1000)))
});

export const approvalRevokeInputSchema = Schema.Struct({
  reason: trimmedNonEmptyString.pipe(Schema.maxLength(500))
});

export type ApprovalInput = Schema.Schema.Type<typeof approvalCreateInputSchema>;
export type ApprovalRevokeInput = Schema.Schema.Type<typeof approvalRevokeInputSchema>;

export const validateApprovalInput = validateInput(
  approvalCreateInputSchema,
  approvalValidationError
);
export const validateApprovalRevokeInput = validateInput(
  approvalRevokeInputSchema,
  approvalValidationError
);
export const approvalJsonError = approvalValidationError;

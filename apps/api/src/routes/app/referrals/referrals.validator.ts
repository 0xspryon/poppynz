import { Schema } from 'effect';
import { validRoles } from '@/api/lib/constants';
import { validateInput } from '@/api/lib/schema-validator';
import { normalizedEmailSchema } from '../auth/signup/signup.validator';

export const referralValidationError = {
  code: 'INVALID_REFERRAL_INPUT',
  message: 'A valid email and role are required.'
} as const;

export const referralCreateSchema = Schema.Struct({
  email: normalizedEmailSchema,
  role: Schema.Literal(...validRoles),
  // Inviting a helper, the inviter may offer to vouch for them: how they know
  // them. A vouch request to the inviter then starts when they join.
  vouchRelationship: Schema.optional(
    Schema.NullOr(Schema.Trim.pipe(Schema.nonEmptyString(), Schema.maxLength(200)))
  )
}).pipe(
  // Only helpers are vouched for.
  Schema.filter((input) => !input.vouchRelationship || input.role === 'service-provider')
);

export type ReferralCreateInput = Schema.Schema.Type<typeof referralCreateSchema>;

export const validateReferralCreateInput = validateInput(
  referralCreateSchema,
  referralValidationError
);

export const referralJsonError = referralValidationError;

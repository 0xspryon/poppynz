import { Schema } from 'effect';
import { validateInput } from '@/api/lib/schema-validator';
import { normalizedEmailSchema } from '../signin/signin.validator';

export const verifyCodeValidationError = {
  code: 'INVALID_VERIFY_CODE_INPUT',
  message: 'An email and a 6-digit code are required.'
} as const;

/** Six digits; spaces people type or paste between groups are dropped. */
const codeSchema = Schema.String.pipe(
  Schema.transform(Schema.String, {
    decode: (code) => code.replace(/\s+/g, ''),
    encode: (code) => code
  }),
  Schema.pattern(/^\d{6}$/)
);

export const verifyCodeInputSchema = Schema.Struct({
  email: normalizedEmailSchema,
  code: codeSchema
});

export type VerifyCodeInput = Schema.Schema.Type<typeof verifyCodeInputSchema>;

export const validateVerifyCodeInput = validateInput(
  verifyCodeInputSchema,
  verifyCodeValidationError
);

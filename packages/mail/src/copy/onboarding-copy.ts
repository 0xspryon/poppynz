import type { CopyText, MailCopy } from '../copy';

/**
 * The shape of the onboarding mails' copy (onboarding.en.ts,
 * onboarding.fr.ts) and the variables each text may use. copy.test.ts fails
 * when a copy file uses a variable that isn't listed here for that text, or
 * leaves out a required one, so wording can be rearranged freely and a typo
 * like `{firstname}` never reaches anyone.
 */

export type MissingProfileField =
  | 'photo'
  | 'firstName'
  | 'lastName'
  | 'phoneNumber'
  | 'location'
  | 'shortBio';

export const documentRejectionCodes = [
  'unreadable',
  'expired',
  'wrong_document',
  'name_mismatch',
  'too_old',
  'other'
] as const;
export type DocumentRejectionCode = (typeof documentRejectionCodes)[number];

/** A step as a mail names it: `line` drops into {step_line}, `button` into
 * {button}. `minutes` is the estimate in {minutes}; leave it out and the
 * sentence using it is left out. */
export type StepText = { line: CopyText; button: string; minutes?: number };

export type FamilyStepText = 'location' | 'needs' | 'safety_check' | 'documents' | 'submit';
export type HelperStepText =
  | 'profile'
  | 'documents'
  | 'services'
  | 'submit'
  | 'vetting'
  | 'payouts';

export type OnboardingCopy = {
  /** Kay's sign-off, under every onboarding mail. */
  signature: { signOff: string; name: string; title: string };
  /** Under every reminder (CASL: who is writing, and a way out). */
  reminderFooter: { why: string; unsubscribe: string; sender: string };
  /** How {missing_fields} names each missing profile field. */
  profileFields: Record<MissingProfileField, string>;
  steps: {
    family: Record<FamilyStepText, StepText>;
    'service-provider': Record<HelperStepText, StepText>;
  };
  reminders: {
    family: Record<'first' | 'second' | 'last', MailCopy>;
    'service-provider': Record<'first' | 'second' | 'last' | 'ready', MailCopy>;
  };
  documentRejected: MailCopy;
  /** What {reason_line} and {reason_short} say for each reason an admin can
   * pick. `other` is the admin's own words. */
  rejectionReasons: Record<
    Exclude<DocumentRejectionCode, 'other'>,
    { line: CopyText; short: CopyText }
  >;
  documentAccepted: MailCopy & {
    /** What {remaining_text} says. */
    remaining: Record<'next' | 'final_review' | 'in_review' | 'approved', CopyText>;
    /** {button} when there is no next step to open. */
    button: string;
  };
};

/** The variables each text may use; `required` ones must appear (a body's
 * button counts as `[button]`). */
export type VariableRule = { allowed: ReadonlyArray<string>; required?: ReadonlyArray<string> };

const reminderVariables = [
  'first_name',
  'done_count',
  'total_count',
  'step_line',
  'button',
  'step_url',
  'minutes',
  'percent',
  'remaining'
];

export const copyVariables = {
  stepLine: { allowed: ['docs_done', 'docs_total', 'missing_documents', 'missing_fields'] },
  reminder: { allowed: reminderVariables, required: ['step_line', '[button]'] },
  ready: { allowed: reminderVariables, required: ['[button]'] },
  documentRejected: {
    allowed: ['first_name', 'doc_name', 'reason_line', 'reason_short', 'documents_url'],
    required: ['reason_line', '[button]']
  },
  rejectionReason: { allowed: ['doc_name', 'months'] },
  documentAccepted: {
    allowed: ['first_name', 'doc_name', 'doc_count', 'remaining_text', 'button', 'step_url'],
    required: ['remaining_text', '[button]']
  },
  acceptedNext: { allowed: ['step_line'], required: ['step_line'] },
  plain: { allowed: [] }
} satisfies Record<string, VariableRule>;

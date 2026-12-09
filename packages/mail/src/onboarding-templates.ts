import { renderBody, fillRequired, type CopyValues, type MailCopy } from './copy';
import { onboardingCopyEn } from './copy/onboarding.en';
import { onboardingCopyFr } from './copy/onboarding.fr';
import type {
  DocumentRejectionCode,
  MissingProfileField,
  OnboardingCopy,
  StepText
} from './copy/onboarding-copy';
import { journeyStepPaths } from './journey-paths';
import { defaultMailLocale, type MailLocale } from './locale';
import {
  escapeHtml,
  labelled,
  layout,
  mailImage,
  paragraph,
  type MailContent,
  type MailRole
} from './templates';

/**
 * Onboarding reminders and document-status mails (spec: "Poppynz onboarding
 * nudge emails", Dec 8, 2026). The words are data in ./copy; this file only
 * decides which copy a mail uses and what fills its {variables}.
 * docs/onboarding-emails-copy.md is generated from both:
 * `bun packages/mail/scripts/onboarding-emails.ts`.
 */

export {
  documentRejectionCodes,
  type DocumentRejectionCode,
  type MissingProfileField
} from './copy/onboarding-copy';

export const onboardingCopy: Record<MailLocale, OnboardingCopy> = {
  en: onboardingCopyEn,
  fr: onboardingCopyFr
};

/** The first thing the applicant still has to do, as the app's getting-
 * started journey has it (`@repo/onboarding`). */
export type OnboardingNextStep =
  | { key: 'location' }
  | { key: 'needs' }
  | { key: 'profile'; missingFields: ReadonlyArray<MissingProfileField> }
  | {
      key: 'documents';
      /** Names of the required documents still owed, as admins named them. */
      missing: ReadonlyArray<string>;
      submitted: number;
      total: number;
      /** Only the safety check (vulnerable sector check) is owed. */
      safetyCheckOnly: boolean;
    }
  | { key: 'services' }
  | { key: 'submit' }
  | { key: 'vetting' }
  | { key: 'payouts' };

export type OnboardingReminderKind = 'first' | 'second' | 'last' | 'ready';

const signatureText = (copy: OnboardingCopy) =>
  [copy.signature.signOff, '', copy.signature.name, copy.signature.title].join('\n');

const signatureHtml = (copy: OnboardingCopy) =>
  paragraph(escapeHtml(copy.signature.signOff)) +
  `<p style="margin:0;"><strong>${escapeHtml(copy.signature.name)}</strong><br />${escapeHtml(copy.signature.title)}</p>` +
  `<p style="margin:12px 0 0;"><img src="${mailImage('logo.png')}" alt="Poppynz Mom Helper" width="110" height="112" style="display:block;border:0;" /></p>`;

const listOf = (items: ReadonlyArray<string>, locale: MailLocale) =>
  new Intl.ListFormat(locale === 'fr' ? 'fr-CA' : 'en-CA', { type: 'conjunction' }).format(items);

/** Document names are typed by admins; French quotes them. */
const documentNames = (names: ReadonlyArray<string>, locale: MailLocale) =>
  listOf(locale === 'fr' ? names.map((name) => `« ${name} »`) : names, locale);

// --- steps -------------------------------------------------------------------

/** The journey step each mail step is, for its page. */
const journeyKeys = {
  family: {
    location: 'profile',
    needs: 'needs',
    documents: 'safety_verification',
    submit: 'submit'
  },
  'service-provider': {
    profile: 'profile',
    services: 'services',
    documents: 'documents',
    submit: 'submit',
    vetting: 'vetting',
    payouts: 'payouts'
  }
} as const;

const homePaths: Record<MailRole, string> = {
  family: journeyStepPaths.family.approval,
  'service-provider': journeyStepPaths['service-provider'].approval
};

const stepLink = (uiOrigin: string, role: MailRole, key: OnboardingNextStep['key']) => {
  const keys: Partial<Record<OnboardingNextStep['key'], string>> = journeyKeys[role];
  const paths: Record<string, string> = journeyStepPaths[role];
  const journeyKey = keys[key];
  return `${uiOrigin}${(journeyKey && paths[journeyKey]) ?? homePaths[role]}`;
};

const stepTextOf = (copy: OnboardingCopy, role: MailRole, step: OnboardingNextStep): StepText => {
  if (role === 'family') {
    const steps = copy.steps.family;
    switch (step.key) {
      case 'location':
      case 'needs':
      case 'submit':
        return steps[step.key];
      case 'documents':
        return step.safetyCheckOnly ? steps.safety_check : steps.documents;
      default:
        // Families have no other steps; the location step stands in.
        return steps.location;
    }
  }
  const steps = copy.steps['service-provider'];
  switch (step.key) {
    case 'location':
    case 'needs':
      return steps.profile;
    default:
      return steps[step.key];
  }
};

/** A step as the mail says it: {step_line}, {button} and {minutes}. */
const describeStep = (
  locale: MailLocale,
  role: MailRole,
  step: OnboardingNextStep,
  uiOrigin: string
) => {
  const copy = onboardingCopy[locale];
  const text = stepTextOf(copy, role, step);
  const values: CopyValues = {
    missing_fields:
      step.key === 'profile'
        ? listOf(
            step.missingFields.map((field) => copy.profileFields[field]),
            locale
          )
        : null,
    missing_documents: step.key === 'documents' ? documentNames(step.missing, locale) : null,
    docs_done: step.key === 'documents' ? step.submitted : null,
    docs_total: step.key === 'documents' ? step.total : null
  };
  return {
    line: fillRequired(text.line, values, locale),
    button: text.button,
    minutes: text.minutes ?? null,
    url: stepLink(uiOrigin, role, step.key)
  };
};

/** Subject, preview and body filled in, inside the mail layout. */
const compose = (
  locale: MailLocale,
  mail: MailCopy,
  values: CopyValues,
  link: string,
  footer?: { html: string; text: string }
) => {
  const copy = onboardingCopy[locale];
  const body = renderBody(mail.body, values, locale, link);
  const preview = fillRequired(mail.preview, values, locale);
  return {
    subject: fillRequired(mail.subject, values, locale),
    html: layout(body.html + signatureHtml(copy), locale, {
      preview,
      ...(footer ? { footerHtml: footer.html } : {})
    }),
    text: [...body.text, signatureText(copy), ...(footer ? [footer.text] : [])].join('\n\n')
  };
};

// --- reminders ---------------------------------------------------------------

export const onboardingReminderMail = (mail: {
  kind: OnboardingReminderKind;
  name: string | null;
  role: MailRole;
  step: OnboardingNextStep;
  /** The getting-started card's "X of Y complete". */
  done: number;
  total: number;
  /** Steps still to do up to and including submitting for review. */
  remaining: number;
  uiOrigin: string;
  /** The page with the unsubscribe button. */
  unsubscribeLink: string;
  /** Where mail apps post their one-click unsubscribe (RFC 8058). */
  unsubscribePostUrl: string;
  locale?: MailLocale;
}): MailContent => {
  const locale = mail.locale ?? defaultMailLocale;
  const copy = onboardingCopy[locale];
  // Only helpers are sent "ready to submit".
  const template =
    mail.kind === 'ready'
      ? copy.reminders['service-provider'].ready
      : copy.reminders[mail.role][mail.kind];
  const step = describeStep(locale, mail.role, mail.step, mail.uiOrigin);
  const footer = copy.reminderFooter;
  const footerText = [
    '--',
    footer.why,
    labelled[locale](footer.unsubscribe, mail.unsubscribeLink),
    footer.sender
  ].join('\n');
  const content = compose(
    locale,
    template,
    {
      first_name: mail.name,
      done_count: mail.done,
      total_count: mail.total,
      // The card's progress bar.
      percent: mail.total > 0 ? Math.round((mail.done / mail.total) * 100) : 0,
      remaining: mail.remaining,
      step_line: step.line,
      button: step.button,
      step_url: step.url,
      minutes: step.minutes
    },
    step.url,
    {
      html: `${escapeHtml(footer.why)} <a href="${escapeHtml(mail.unsubscribeLink)}" style="color:#78716c;">${escapeHtml(footer.unsubscribe)}</a><br />${escapeHtml(footer.sender)}`,
      text: footerText
    }
  );
  return {
    ...content,
    headers: {
      'List-Unsubscribe': `<${mail.unsubscribePostUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
    }
  };
};

// --- document status ---------------------------------------------------------

/** Why a document was refused: the full sentence, or the short one used as
 * the preview. `other` is the admin's own words. */
export const documentRejectionReason = (input: {
  code: DocumentRejectionCode | null;
  text: string;
  documentName: string;
  validityMonths: number;
  locale: MailLocale;
  short?: boolean;
}): string => {
  if (input.code === null || input.code === 'other') return input.text;
  const reason = onboardingCopy[input.locale].rejectionReasons[input.code];
  return fillRequired(
    input.short ? reason.short : reason.line,
    { doc_name: documentNames([input.documentName], input.locale), months: input.validityMonths },
    input.locale
  );
};

export const documentRejectedMail = (mail: {
  name: string | null;
  role: MailRole;
  documentName: string;
  code: DocumentRejectionCode | null;
  /** The admin's words, used for `other`. */
  reason: string;
  validityMonths: number;
  uiOrigin: string;
  locale?: MailLocale;
}): MailContent => {
  const locale = mail.locale ?? defaultMailLocale;
  const reason = (short: boolean) =>
    documentRejectionReason({ ...mail, text: mail.reason, locale, short });
  const link = stepLink(mail.uiOrigin, mail.role, 'documents');
  return compose(
    locale,
    onboardingCopy[locale].documentRejected,
    {
      first_name: mail.name,
      doc_name: documentNames([mail.documentName], locale),
      reason_line: reason(false),
      reason_short: reason(true),
      documents_url: link
    },
    link
  );
};

/** What the applicant is told after "your document has been verified". */
export type AfterAcceptance =
  /** The journey's next step: one before submitting, or vetting or payouts. */
  | { kind: 'next'; step: OnboardingNextStep }
  /** Submitted, every required document approved. */
  | { kind: 'final_review' }
  /** Submitted, other documents still with the team. */
  | { kind: 'in_review' }
  | { kind: 'approved' };

export const documentsAcceptedMail = (mail: {
  name: string | null;
  role: MailRole;
  documentNames: ReadonlyArray<string>;
  after: AfterAcceptance;
  uiOrigin: string;
  locale?: MailLocale;
}): MailContent => {
  const locale = mail.locale ?? defaultMailLocale;
  const copy = onboardingCopy[locale].documentAccepted;
  const step =
    mail.after.kind === 'next'
      ? describeStep(locale, mail.role, mail.after.step, mail.uiOrigin)
      : null;
  const remainingText = step
    ? fillRequired(copy.remaining.next, { step_line: step.line }, locale)
    : fillRequired(
        copy.remaining[mail.after.kind as Exclude<AfterAcceptance['kind'], 'next'>],
        {},
        locale
      );
  const link = step?.url ?? `${mail.uiOrigin}${homePaths[mail.role]}`;
  return compose(
    locale,
    copy,
    {
      first_name: mail.name,
      doc_name: documentNames(mail.documentNames, locale),
      doc_count: mail.documentNames.length,
      remaining_text: remainingText,
      button: step?.button ?? copy.button,
      step_url: link
    },
    link
  );
};

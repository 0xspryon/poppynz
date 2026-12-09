/**
 * Every onboarding and document-status mail, in both languages.
 *
 *   bun packages/mail/scripts/onboarding-emails.ts
 *     writes docs/onboarding-emails-copy.md, the copy as people receive it.
 *   RESEND_API_KEY=… bun packages/mail/scripts/onboarding-emails.ts you@poppynz.com
 *     sends them all to a test inbox. The mailer's dev rule applies: only
 *     @poppynz.com addresses and the admin accounts (ADMIN_ACCOUNTS) receive
 *     anything, so this can never reach a user.
 */
import { mailConfig } from '@repo/env';
import { Effect } from 'effect';
import { mailLocales, type MailLocale } from '../src/locale';
import { makeMailer } from '../src/mailer';
import {
  documentRejectedMail,
  documentRejectionCodes,
  documentRejectionReason,
  documentsAcceptedMail,
  onboardingReminderMail,
  type OnboardingNextStep,
  type OnboardingReminderKind
} from '../src/onboarding-templates';
import type { MailContent, MailRole } from '../src/templates';

// Imported by a test that checks the doc is current: then there is no inbox.
const testInbox = import.meta.main ? process.argv[2] : undefined;
const uiOrigin = testInbox ? 'https://app.staging.poppynz.com' : '';

// The getting-started journey's order, and its counts for somebody at that
// step with everything before it done.
const steps: Record<MailRole, Array<OnboardingNextStep>> = {
  family: [
    { key: 'location' },
    { key: 'needs' },
    {
      key: 'documents',
      missing: ['Vulnerable Sector Check'],
      submitted: 0,
      total: 1,
      safetyCheckOnly: true
    },
    { key: 'submit' }
  ],
  'service-provider': [
    { key: 'profile', missingFields: ['photo', 'location', 'shortBio'] },
    { key: 'services' },
    {
      key: 'documents',
      missing: ['Government-issued ID', 'Criminal Record Check'],
      submitted: 1,
      total: 3,
      safetyCheckOnly: false
    },
    { key: 'submit' }
  ]
};
const totals: Record<MailRole, number> = { family: 5, 'service-provider': 7 };

const reminderOf = (
  role: MailRole,
  kind: OnboardingReminderKind,
  stepIndex: number,
  locale: MailLocale
) => ({
  kind,
  name: 'Sam',
  role,
  step: steps[role][stepIndex]!,
  done: stepIndex,
  total: totals[role],
  // Up to and including submitting.
  remaining: steps[role].length - stepIndex,
  uiOrigin,
  unsubscribeLink: `${uiOrigin}/unsubscribe/test`,
  unsubscribePostUrl: `${uiOrigin}/api/v1/unsubscribe/test`,
  locale
});

type Sample = { title: string; content: (locale: MailLocale) => MailContent };

// Each reminder is shown with a different next step, so every step's sentence
// appears somewhere; any reminder can carry any step.
const reminders: Array<[string, MailRole, OnboardingReminderKind, number]> = [
  ['Family reminder 1 (day 1), next step: services', 'family', 'first', 1],
  ['Family reminder 2 (day 3), next step: safety check', 'family', 'second', 2],
  ['Family reminder 3 (day 7, last), next step: submit', 'family', 'last', 3],
  ['Family reminder 1, nothing done yet, next step: location', 'family', 'first', 0],
  ['Helper reminder 1 (day 1), next step: services', 'service-provider', 'first', 1],
  ['Helper reminder 2 (day 3), next step: documents', 'service-provider', 'second', 2],
  ['Helper reminder 3 (day 7, last), next step: submit', 'service-provider', 'last', 3],
  ['Helper reminder 1, nothing done yet, next step: profile', 'service-provider', 'first', 0],
  ['Helper: ready to submit (replaces the next reminder)', 'service-provider', 'ready', 3]
];

const samples: Array<Sample> = [
  ...reminders.map(([title, role, kind, step]) => ({
    title,
    content: (locale: MailLocale) => onboardingReminderMail(reminderOf(role, kind, step, locale))
  })),
  {
    title: 'Document needs re-upload',
    content: (locale) =>
      documentRejectedMail({
        name: 'Sam',
        role: 'family',
        documentName: 'Vulnerable Sector Check',
        code: 'unreadable',
        reason: '',
        validityMonths: 12,
        uiOrigin,
        locale
      })
  },
  {
    title: 'Document accepted, something left to do',
    content: (locale) =>
      documentsAcceptedMail({
        name: 'Sam',
        role: 'service-provider',
        documentNames: ['Criminal Record Check'],
        after: { kind: 'next', step: { key: 'services' } },
        uiOrigin,
        locale
      })
  },
  {
    title: 'Document accepted after submitting, vetting next',
    content: (locale) =>
      documentsAcceptedMail({
        name: 'Sam',
        role: 'service-provider',
        documentNames: ['Criminal Record Check'],
        after: { kind: 'next', step: { key: 'vetting' } },
        uiOrigin,
        locale
      })
  },
  {
    title: 'Document accepted after approval, payouts next',
    content: (locale) =>
      documentsAcceptedMail({
        name: 'Sam',
        role: 'service-provider',
        documentNames: ['Work permit'],
        after: { kind: 'next', step: { key: 'payouts' } },
        uiOrigin,
        locale
      })
  },
  {
    title: 'Several documents accepted within the hour, nothing left',
    content: (locale) =>
      documentsAcceptedMail({
        name: 'Sam',
        role: 'service-provider',
        documentNames: ['Government-issued ID', 'Criminal Record Check'],
        after: { kind: 'final_review' },
        uiOrigin,
        locale
      })
  },
  {
    title: 'Document accepted, others still with our team',
    content: (locale) =>
      documentsAcceptedMail({
        name: 'Sam',
        role: 'service-provider',
        documentNames: ['Government-issued ID'],
        after: { kind: 'in_review' },
        uiOrigin,
        locale
      })
  }
];

const previewOf = (content: MailContent) =>
  (/display:none[^>]*>([^<]*)</.exec(content.html)?.[1] ?? '')
    .replaceAll('&#39;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

const languageNames: Record<MailLocale, string> = { en: 'English', fr: 'Français' };

export const onboardingEmailsMarkdown = () =>
  [
    '# Onboarding emails: the copy',
    '',
    'Generated by `bun packages/mail/scripts/onboarding-emails.ts` from the copy in',
    '`packages/mail/src/copy/onboarding.en.ts` and `onboarding.fr.ts`. Edit the copy there,',
    'then run the script again.',
    '',
    '"Sam" and the document names are examples. A line such as `Choose services: /family/needs` is',
    'the button and the page it opens.',
    '',
    ...samples.flatMap((sample) => [
      `## ${sample.title}`,
      '',
      ...mailLocales.flatMap((locale) => {
        const content = sample.content(locale);
        return [
          `### ${languageNames[locale]}`,
          '',
          `- **Subject:** ${content.subject}`,
          `- **Preview:** ${previewOf(content)}`,
          '',
          '```text',
          content.text,
          '```',
          ''
        ];
      })
    ]),
    '## Reasons an admin can pick when refusing a document',
    '',
    ...mailLocales.flatMap((locale) => [
      `### ${languageNames[locale]}`,
      '',
      ...documentRejectionCodes.map(
        (code) =>
          `- \`${code}\`: ${documentRejectionReason({
            code,
            text: locale === 'fr' ? '(le texte saisi par l’admin)' : '(the text the admin types)',
            documentName: 'Vulnerable Sector Check',
            validityMonths: 12,
            locale
          })}`
      ),
      ''
    ])
  ].join('\n');

export const onboardingEmailsDoc = new URL(
  '../../../docs/onboarding-emails-copy.md',
  import.meta.url
);

if (!import.meta.main) {
  // Imported: only the markdown is wanted.
} else if (!testInbox) {
  await Bun.write(onboardingEmailsDoc, onboardingEmailsMarkdown());
  console.log(`${samples.length} mails written to docs/onboarding-emails-copy.md`);
} else {
  const config = Effect.runSync(mailConfig);
  const mailer = makeMailer({ ...config, environment: 'dev' });
  for (const locale of mailLocales) {
    for (const [, role, kind, step] of reminders) {
      await Effect.runPromise(
        mailer.sendOnboardingReminder({
          email: testInbox,
          ...reminderOf(role, kind, step, locale),
          idempotencyKey: `test-${crypto.randomUUID()}`
        })
      );
      // Resend allows a couple of requests a second.
      await Bun.sleep(600);
    }
    const common = { email: testInbox, name: 'Sam', uiOrigin, locale } as const;
    await Effect.runPromise(
      mailer.sendDocumentRejected({
        ...common,
        role: 'family',
        documentName: 'Vulnerable Sector Check',
        code: 'unreadable',
        reason: '',
        validityMonths: 12
      })
    );
    await Bun.sleep(600);
    await Effect.runPromise(
      mailer.sendDocumentsAccepted({
        ...common,
        role: 'service-provider',
        documentNames: ['Government-issued ID', 'Criminal Record Check'],
        after: { kind: 'final_review' }
      })
    );
    await Bun.sleep(600);
  }
}

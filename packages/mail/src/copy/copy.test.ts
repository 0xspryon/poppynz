import { describe, expect, it } from 'bun:test';
import { buttonOf, fill, formsOf, variablesOf, type CopyText, type MailCopy } from '../copy';
import { mailLocales } from '../locale';
import { onboardingCopy } from '../onboarding-templates';
import { copyVariables, type OnboardingCopy, type VariableRule } from './onboarding-copy';

/**
 * Holds every copy file to the variables onboarding-copy.ts allows, so the
 * wording can be rewritten freely while the mails keep working.
 */

type Text = { where: string; text: CopyText; rule: VariableRule };

const textsOf = (copy: OnboardingCopy): Array<Text> => {
  const texts: Array<Text> = [];
  const mail = (where: string, mail: MailCopy, rule: VariableRule) => {
    texts.push({ where: `${where}.subject`, text: mail.subject, rule: { allowed: rule.allowed } });
    texts.push({ where: `${where}.preview`, text: mail.preview, rule: { allowed: rule.allowed } });
    mail.body.forEach((text, i) =>
      texts.push({ where: `${where}.body[${i}]`, text, rule: { allowed: rule.allowed } })
    );
  };
  for (const [role, steps] of Object.entries(copy.steps)) {
    for (const [key, step] of Object.entries(steps)) {
      texts.push({
        where: `steps.${role}.${key}.line`,
        text: step.line,
        rule: copyVariables.stepLine
      });
      texts.push({
        where: `steps.${role}.${key}.button`,
        text: step.button,
        rule: copyVariables.plain
      });
    }
  }
  for (const [role, reminders] of Object.entries(copy.reminders)) {
    for (const [kind, reminder] of Object.entries(reminders)) {
      mail(
        `reminders.${role}.${kind}`,
        reminder,
        kind === 'ready' ? copyVariables.ready : copyVariables.reminder
      );
    }
  }
  mail('documentRejected', copy.documentRejected, copyVariables.documentRejected);
  for (const [code, reason] of Object.entries(copy.rejectionReasons)) {
    texts.push({
      where: `rejectionReasons.${code}.line`,
      text: reason.line,
      rule: copyVariables.rejectionReason
    });
    texts.push({
      where: `rejectionReasons.${code}.short`,
      text: reason.short,
      rule: copyVariables.rejectionReason
    });
  }
  mail('documentAccepted', copy.documentAccepted, copyVariables.documentAccepted);
  for (const [kind, text] of Object.entries(copy.documentAccepted.remaining)) {
    texts.push({
      where: `documentAccepted.remaining.${kind}`,
      text,
      rule: kind === 'next' ? copyVariables.acceptedNext : copyVariables.plain
    });
  }
  const plain = [
    ...Object.entries(copy.signature),
    ...Object.entries(copy.reminderFooter),
    ...Object.entries(copy.profileFields),
    ['documentAccepted.button', copy.documentAccepted.button] as const
  ];
  for (const [where, text] of plain) texts.push({ where, text, rule: copyVariables.plain });
  return texts;
};

/** The mails with required variables, and what they require. */
const mailsOf = (copy: OnboardingCopy): Array<[string, MailCopy, VariableRule]> => [
  ...Object.entries(copy.reminders).flatMap(([role, reminders]) =>
    Object.entries(reminders).map(
      ([kind, mail]) =>
        [
          `reminders.${role}.${kind}`,
          mail,
          kind === 'ready' ? copyVariables.ready : copyVariables.reminder
        ] as [string, MailCopy, VariableRule]
    )
  ),
  ['documentRejected', copy.documentRejected, copyVariables.documentRejected],
  ['documentAccepted', copy.documentAccepted, copyVariables.documentAccepted]
];

/** The shape of a copy file: every key, and which kind each text is. */
const shapeOf = (value: unknown): unknown => {
  if (typeof value === 'string') return 'text';
  if (typeof value === 'number') return 'number';
  if (Array.isArray(value)) return value.map(shapeOf);
  if (value && typeof value === 'object') {
    if ('count' in value) return { count: (value as { count: string }).count };
    if ('if' in value) return { if: (value as { if: string }).if };
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => [key, shapeOf(child)])
    );
  }
  return typeof value;
};

describe.each([...mailLocales])('onboarding copy (%s)', (locale) => {
  const copy = onboardingCopy[locale];

  it('uses only the variables each text allows', () => {
    const wrong = textsOf(copy).flatMap(({ where, text, rule }) =>
      variablesOf(text)
        .filter((name) => !rule.allowed.includes(name))
        .map((name) => `${where}: {${name}}`)
    );
    expect(wrong).toEqual([]);
  });

  it('writes every variable as {lower_case}', () => {
    const malformed = textsOf(copy).flatMap(({ where, text }) =>
      formsOf(text)
        .filter((form) => /[{}]/.test(form.replace(/\{[a-z_]+\}/g, '')))
        .map((form) => `${where}: ${form}`)
    );
    expect(malformed).toEqual([]);
  });

  it('keeps the variables and the button each mail needs', () => {
    const missing = mailsOf(copy).flatMap(([where, mail, rule]) => {
      const used = new Set(mail.body.flatMap(variablesOf));
      const buttons = mail.body.filter((text) =>
        formsOf(text).every((form) => buttonOf(form) !== null)
      ).length;
      return [
        ...(rule.required ?? [])
          .filter((name) => (name === '[button]' ? buttons !== 1 : !used.has(name)))
          .map((name) => `${where}: ${name === '[button]' ? 'one [button] line' : `{${name}}`}`)
      ];
    });
    const acceptedNext = variablesOf(copy.documentAccepted.remaining.next);
    if (!acceptedNext.includes('step_line'))
      missing.push('documentAccepted.remaining.next: {step_line}');
    expect(missing).toEqual([]);
  });

  it('has a plural form for every number it counts', () => {
    const plurals = textsOf(copy).flatMap(({ text }) =>
      typeof text === 'object' && 'count' in text ? [text] : []
    );
    for (const text of plurals) {
      for (const value of [1, 2, 5]) {
        expect(fill(text, { ...fillers, [text.count]: value }, locale)).not.toBeNull();
      }
    }
  });

  it('has the same keys and forms as the English copy', () => {
    expect(shapeOf(copy)).toEqual(shapeOf(onboardingCopy.en));
  });
});

/** A value for every variable, for filling texts in tests. */
const fillers = Object.fromEntries(
  [...new Set(Object.values(copyVariables).flatMap((rule) => rule.allowed))].map((name) => [
    name,
    'x'
  ])
);

describe('docs/onboarding-emails-copy.md', () => {
  it('shows the copy as it is now', async () => {
    const { onboardingEmailsDoc, onboardingEmailsMarkdown } =
      await import('../../scripts/onboarding-emails');
    const doc = await Bun.file(onboardingEmailsDoc).text();
    // Run `bun packages/mail/scripts/onboarding-emails.ts` after changing copy.
    expect(doc).toBe(onboardingEmailsMarkdown());
  });
});

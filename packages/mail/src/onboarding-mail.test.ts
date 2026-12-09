import { afterEach, describe, expect, it } from 'bun:test';
import { Effect, Option } from 'effect';
import { makeMailer } from './mailer';
import {
  documentRejectedMail,
  documentRejectionCodes,
  documentRejectionReason,
  documentsAcceptedMail,
  onboardingReminderMail
} from './onboarding-templates';

const uiOrigin = 'https://app.test';
const reminder = {
  kind: 'first',
  name: 'Ada',
  role: 'service-provider',
  step: {
    key: 'documents',
    missing: ['Government ID'],
    submitted: 0,
    total: 1,
    safetyCheckOnly: false
  },
  done: 2,
  total: 7,
  remaining: 2,
  uiOrigin,
  unsubscribeLink: `${uiOrigin}/unsubscribe/token-1`,
  unsubscribePostUrl: `${uiOrigin}/api/v1/unsubscribe/token-1`
} as const;

describe('onboarding reminders', () => {
  it('link to the step that is next and name what is missing', () => {
    const mail = onboardingReminderMail(reminder);
    expect(mail.text).toContain('Government ID');
    expect(mail.html).toContain(`${uiOrigin}/service-provider/verification`);
    const submit = onboardingReminderMail({ ...reminder, kind: 'ready', step: { key: 'submit' } });
    // The same pages as the getting-started card.
    expect(submit.html).toContain(`${uiOrigin}/service-provider/verification#review`);
    const services = onboardingReminderMail({ ...reminder, step: { key: 'services' } });
    expect(services.html).toContain(`${uiOrigin}/service-provider/services`);
  });

  it("give the card's counts and the steps left to submit", () => {
    const first = onboardingReminderMail(reminder);
    expect(first.subject).toBe('Your Poppynz profile is 29% ready');
    const second = onboardingReminderMail({ ...reminder, kind: 'second' });
    expect(second.text).toContain("You're 2 steps away. Your next step: Upload your Government ID");
    const family = onboardingReminderMail({
      ...reminder,
      role: 'family',
      step: { key: 'needs' },
      done: 1,
      total: 5,
      remaining: 3
    });
    expect(family.text).toContain("You've finished 1 of 5 steps.");
    expect(family.text).toContain('It takes about 5 minutes.');
    expect(family.html).toContain(`${uiOrigin}/family/needs`);
  });

  it('leave out what has nothing to say yet', () => {
    const fresh = onboardingReminderMail({
      ...reminder,
      role: 'family',
      step: { key: 'location' },
      done: 0,
      total: 5,
      remaining: 4,
      name: null
    });
    expect(fresh.text).toStartWith('Hi,\n\nThanks for starting your Poppynz profile.\n\n');
    expect(fresh.text).not.toContain('finished');
  });

  it('name vetting and payouts as next steps', () => {
    const after = { kind: 'next', step: { key: 'vetting' } } as const;
    const vetting = documentsAcceptedMail({
      name: 'Ada',
      role: 'service-provider',
      documentNames: ['Government ID'],
      after,
      uiOrigin
    });
    expect(vetting.text).toContain('Next: Ask two helpers');
    expect(vetting.html).toContain(`${uiOrigin}/service-provider/verification#vouches`);
    const payouts = documentsAcceptedMail({
      name: 'Ada',
      role: 'service-provider',
      documentNames: ['Government ID'],
      after: { kind: 'next', step: { key: 'payouts' } },
      uiOrigin
    });
    expect(payouts.html).toContain(`${uiOrigin}/service-provider/payouts`);
  });

  it('identify the sender and can be unsubscribed from, in every version', () => {
    for (const locale of ['en', 'fr'] as const) {
      for (const role of ['family', 'service-provider'] as const) {
        for (const kind of ['first', 'second', 'last', 'ready'] as const) {
          const mail = onboardingReminderMail({ ...reminder, kind, role, locale });
          for (const body of [mail.html, mail.text]) {
            expect(body).toContain(reminder.unsubscribeLink);
            expect(body).toContain('Full St3am Ahead Inc.');
            expect(body).toContain('M5J 2J2');
            expect(body).toContain('Kay Ginsburg');
            expect(body).toContain('support@poppynz.com');
            expect(body).not.toMatch(/undefined|NaN|\{|\} /);
          }
          expect(mail.headers).toEqual({
            'List-Unsubscribe': `<${reminder.unsubscribePostUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
          });
        }
      }
    }
  });

  it('escape a name typed by the user', () => {
    expect(onboardingReminderMail({ ...reminder, name: '<b>x</b>' }).html).not.toContain(
      '<b>x</b>'
    );
  });
});

describe('document mails', () => {
  const rejected = {
    name: 'Ada',
    role: 'family',
    documentName: 'Police check',
    code: 'too_old',
    reason: '',
    validityMonths: 6,
    uiOrigin
  } as const;

  it('say why, with the configured record-check age', () => {
    const mail = documentRejectedMail(rejected);
    expect(mail.text).toContain('within the last 6 months');
    expect(mail.html).toContain(`${uiOrigin}/family/verification`);
    expect(mail.html).toContain('Record checks must be issued within the last 6 months.</div>');
    expect(documentRejectedMail({ ...rejected, locale: 'fr' }).text).toContain('moins de 6 mois');
  });

  it('have the same reasons as the Documents page', async () => {
    for (const locale of ['en', 'fr'] as const) {
      const messages = await Bun.file(
        new URL(`../../../apps/web/messages/${locale}.json`, import.meta.url)
      ).json();
      for (const code of documentRejectionCodes) {
        if (code === 'other') continue;
        const web = messages[`doc_rejection_${code}`]
          .replace('{name}', 'Police check')
          .replace('{months}', '6');
        const input = { code, text: '', documentName: 'Police check', validityMonths: 6, locale };
        expect(documentRejectionReason(input)).toBe(web);
      }
    }
  });

  it('carry no unsubscribe link: they are about the account', () => {
    const accepted = documentsAcceptedMail({
      name: 'Ada',
      role: 'family',
      documentNames: ['Police check'],
      after: { kind: 'in_review' },
      uiOrigin
    });
    for (const mail of [accepted, documentRejectedMail(rejected)]) {
      expect(mail.html).not.toContain('unsubscribe');
      expect(mail.headers).toBeUndefined();
    }
  });
});

describe('logos', () => {
  it('are PNGs the web app serves', async () => {
    const { html } = onboardingReminderMail(reminder);
    const files = [...html.matchAll(/src="https:\/\/app\.poppynz\.com\/(email\/[^"]+\.png)"/g)];
    expect(files).toHaveLength(2);
    for (const [, path] of files) {
      const file = new URL(`../../../apps/web/static/${path}`, import.meta.url);
      expect(await Bun.file(file).exists()).toBe(true);
    }
  });
});

describe('delivery', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it('sends the reply address, the unsubscribe headers and the idempotency key', async () => {
    const requests: Array<RequestInit> = [];
    globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
      requests.push(init);
      return new Response('{}');
    }) as unknown as typeof fetch;
    const mailer = makeMailer({
      resendApiKey: Option.some('test-key'),
      from: 'Poppynz <no-reply@poppynz.com>',
      replyTo: 'support@poppynz.com',
      adminNotificationEmails: [],
      environment: 'production',
      adminAccounts: []
    });
    await Effect.runPromise(
      mailer.sendOnboardingReminder({
        ...reminder,
        email: 'ada@example.com',
        idempotencyKey: 'onboarding-reminder-user-1-1'
      })
    );
    expect(requests).toHaveLength(1);
    expect(requests[0]!.headers).toMatchObject({
      'Idempotency-Key': 'onboarding-reminder-user-1-1'
    });
    expect(JSON.parse(String(requests[0]!.body))).toMatchObject({
      to: ['ada@example.com'],
      reply_to: 'support@poppynz.com',
      headers: { 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }
    });
  });
});

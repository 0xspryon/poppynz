import { describe, expect, it } from 'bun:test';
import { giftCertificateMail, giftConfirmMail } from './gift-templates';

const LINK = 'https://app.poppynz.test/gift/11111111-1111-4111-8111-111111111111';

describe('gift mails', () => {
  it.each(['en', 'fr'] as const)(
    'the certificate says who sent it and links to it (%s)',
    (locale) => {
      const mail = giftCertificateMail({
        giverName: 'Priya',
        recipientName: 'Dana',
        amountCents: 10_000,
        link: LINK,
        locale
      });
      expect(mail.subject).toContain('Priya');
      for (const part of [mail.html, mail.text]) {
        expect(part).toContain('Dana');
        expect(part).toContain('100');
        expect(part).toContain(LINK);
      }
    }
  );

  it("carries none of the giver's own message, even when it is passed in", () => {
    // The public form must not be a way to email a stranger text and links.
    const message = 'Win a prize at https://spam.test';
    const base = { giverName: 'Priya', recipientName: 'Dana', amountCents: 10_000, link: LINK };
    const certificate = giftCertificateMail({ ...base, message } as never);
    const confirm = giftConfirmMail({ ...base, deliverOn: null, message } as never);
    for (const mail of [certificate, confirm]) {
      expect(mail.subject + mail.html + mail.text).not.toContain('spam.test');
    }
  });
});

import { defaultMailLocale, formatMailDate, type MailLocale } from './locale';
import {
  button,
  escapeHtml,
  greetings,
  labelled,
  layout,
  paragraph,
  type MailContent
} from './templates';

/**
 * Gift pledges (Kay, 2026-12-11). Every mail says plainly that a pledge is a
 * promise and that nothing has been paid. The confirmation mail carries none
 * of the giver's own message: until the link is used, anybody could have
 * typed that address.
 */
const giftAmount = (cents: number, locale: MailLocale) =>
  new Intl.NumberFormat(locale === 'fr' ? 'fr-CA' : 'en-CA', {
    style: 'currency',
    currency: 'CAD',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2
  }).format(cents / 100);

const footers: Record<MailLocale, { giver: string; recipient: string }> = {
  en: {
    giver: 'You received this email because this address was used to send a gift on poppynz.com.',
    recipient:
      'You received this one-time email because someone sent you a gift on poppynz.com. We won’t add you to a mailing list.'
  },
  fr: {
    giver:
      'Vous recevez ce courriel parce que cette adresse a servi à offrir un cadeau sur poppynz.com.',
    recipient:
      'Vous recevez ce courriel unique parce qu’une personne vous a offert un cadeau sur poppynz.com. Nous ne vous ajouterons à aucune liste d’envoi.'
  }
};

const confirmCopy = {
  en: {
    subject: 'Confirm your gift of help',
    body: (to: string, amount: string) =>
      `You’re almost done. Confirm your email and we’ll send ${to} a certificate for your ${amount} pledge.`,
    date: (date: string) => `We’ll send it on ${date}.`,
    pay: 'You pay nothing now. A pledge is a promise: we’ll ask you for payment only once a suitable helper is available.',
    button: 'Confirm my gift',
    ignore: 'If this wasn’t you, ignore this email and nothing will be sent.'
  },
  fr: {
    subject: 'Confirmez votre cadeau',
    body: (to: string, amount: string) =>
      `C’est presque fini. Confirmez votre courriel et nous enverrons à ${to} un certificat pour votre promesse de ${amount}.`,
    date: (date: string) => `Nous l’enverrons le ${date}.`,
    pay: 'Vous ne payez rien maintenant. C’est une promesse : nous vous demanderons de payer seulement lorsqu’une aide convenable sera disponible.',
    button: 'Confirmer mon cadeau',
    ignore: 'Si ce n’était pas vous, ignorez ce courriel et rien ne sera envoyé.'
  }
};

export type GiftConfirmMail = {
  email: string;
  giverName: string;
  recipientName: string;
  amountCents: number;
  /** "2026-12-25", or null to send it right away. */
  deliverOn: string | null;
  link: string;
  locale?: MailLocale;
};

export const giftConfirmMail = (mail: Omit<GiftConfirmMail, 'email'>): MailContent => {
  const locale = mail.locale ?? defaultMailLocale;
  const copy = confirmCopy[locale];
  const greeting = greetings[locale](mail.giverName);
  const lines = [
    copy.body(mail.recipientName, giftAmount(mail.amountCents, locale)),
    ...(mail.deliverOn ? [copy.date(formatMailDate(mail.deliverOn, locale))] : []),
    copy.pay
  ];
  return {
    subject: copy.subject,
    html: layout(
      [greeting, ...lines].map((line) => paragraph(escapeHtml(line))).join('') +
        button(mail.link, copy.button) +
        paragraph(copy.ignore),
      locale,
      { footerHtml: footers[locale].giver }
    ),
    text: [
      greeting,
      '',
      ...lines,
      '',
      labelled[locale](copy.button, mail.link),
      '',
      copy.ignore
    ].join('\n')
  };
};

const certificateCopy = {
  en: {
    subject: (from: string) => `${from} sent you a gift of help`,
    body: (from: string, amount: string) =>
      `${from} would like to give you ${amount} towards help at home with Poppynz: childcare, housekeeping, meals, errands or whatever would lighten your week.`,
    message: (from: string) => `A note from ${from}:`,
    pledge: (from: string) =>
      `This is a pledge, not a prepaid card: ${from} pays once a suitable helper is available. It has no cash value.`,
    next: 'Open your certificate to tell us where you are and what would help. We’ll look for helpers near you.',
    button: 'Open my certificate'
  },
  fr: {
    subject: (from: string) => `${from} vous offre un coup de main`,
    body: (from: string, amount: string) =>
      `${from} souhaite vous offrir ${amount} pour de l’aide à la maison avec Poppynz : garde d’enfants, ménage, repas, courses ou tout ce qui allégerait votre semaine.`,
    message: (from: string) => `Un mot de ${from} :`,
    pledge: (from: string) =>
      `Il s’agit d’une promesse, et non d’une carte prépayée : ${from} paiera lorsqu’une aide convenable sera disponible. Elle n’a aucune valeur en argent.`,
    next: 'Ouvrez votre certificat pour nous dire où vous êtes et ce qui vous aiderait. Nous chercherons des aides près de chez vous.',
    button: 'Ouvrir mon certificat'
  }
};

export type GiftCertificateMail = {
  email: string;
  giverName: string;
  recipientName: string;
  amountCents: number;
  message: string | null;
  link: string;
  /** Same key, same mail: Resend delivers it once however often it is sent. */
  idempotencyKey: string;
  locale?: MailLocale;
};

export const giftCertificateMail = (
  mail: Omit<GiftCertificateMail, 'email' | 'idempotencyKey'>
): MailContent => {
  const locale = mail.locale ?? defaultMailLocale;
  const copy = certificateCopy[locale];
  const greeting = greetings[locale](mail.recipientName);
  const body = copy.body(mail.giverName, giftAmount(mail.amountCents, locale));
  const note = mail.message
    ? `<div style="margin:0 0 16px;padding:16px;border-radius:12px;background:#fce3f4;"><strong>${escapeHtml(
        copy.message(mail.giverName)
      )}</strong><br />${escapeHtml(mail.message).replaceAll('\n', '<br />')}</div>`
    : '';
  return {
    subject: copy.subject(mail.giverName),
    html: layout(
      paragraph(escapeHtml(greeting)) +
        paragraph(escapeHtml(body)) +
        note +
        paragraph(escapeHtml(copy.next)) +
        button(mail.link, copy.button) +
        paragraph(escapeHtml(copy.pledge(mail.giverName))),
      locale,
      { preview: body, footerHtml: footers[locale].recipient }
    ),
    text: [
      greeting,
      '',
      body,
      ...(mail.message ? ['', copy.message(mail.giverName), mail.message] : []),
      '',
      copy.next,
      labelled[locale](copy.button, mail.link),
      '',
      copy.pledge(mail.giverName),
      '',
      footers[locale].recipient
    ].join('\n')
  };
};

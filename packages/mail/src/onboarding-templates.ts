import { defaultMailLocale, type MailLocale } from './locale';
import {
  button,
  escapeHtml,
  greetings,
  labelled,
  layout,
  mailImage,
  paragraph,
  type MailContent,
  type MailRole
} from './templates';

/**
 * Onboarding reminders and document-status mails (spec: "Poppynz onboarding
 * nudge emails", Dec 8, 2026). docs/onboarding-emails-copy.md is generated
 * from this file: `bun packages/mail/scripts/onboarding-emails.ts`.
 */

export type MissingProfileField =
  | 'photo'
  | 'firstName'
  | 'lastName'
  | 'phoneNumber'
  | 'location'
  | 'shortBio';

/** The first thing the applicant still has to do. */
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
  | { key: 'submit' };

export type OnboardingReminderKind = 'first' | 'second' | 'last' | 'ready';

export const documentRejectionCodes = [
  'unreadable',
  'expired',
  'wrong_document',
  'name_mismatch',
  'too_old',
  'other'
] as const;
export type DocumentRejectionCode = (typeof documentRejectionCodes)[number];

/** Kay's own sign-off. */
const signOff: Record<MailLocale, string> = {
  en: 'Powered by coffee & love,',
  fr: 'Avec du café et beaucoup d’amour,'
};
const signer = { name: 'Kay Ginsburg', title: 'Founder, CEO' };

const signatureText = (locale: MailLocale) =>
  [signOff[locale], '', signer.name, signer.title].join('\n');

const signatureHtml = (locale: MailLocale) =>
  paragraph(escapeHtml(signOff[locale])) +
  `<p style="margin:0;"><strong>${signer.name}</strong><br />${signer.title}</p>` +
  `<p style="margin:12px 0 0;"><img src="${mailImage('logo.png')}" alt="Poppynz Mom Helper" width="110" height="112" style="display:block;border:0;" /></p>`;

const listOf = (items: ReadonlyArray<string>, locale: MailLocale) =>
  new Intl.ListFormat(locale === 'fr' ? 'fr-CA' : 'en-CA', { type: 'conjunction' }).format(items);

/** Document names are typed by admins; French quotes them. */
const documentNames: Record<MailLocale, (names: ReadonlyArray<string>) => string> = {
  en: (names) => listOf(names, 'en'),
  fr: (names) =>
    listOf(
      names.map((name) => `« ${name} »`),
      'fr'
    )
};

// --- steps -------------------------------------------------------------------

const stepPaths: Record<MailRole, Partial<Record<OnboardingNextStep['key'], string>>> = {
  family: {
    location: '/family/profile',
    needs: '/family/needs',
    documents: '/family/documents',
    submit: '/family/approval'
  },
  'service-provider': {
    profile: '/service-provider/profile',
    documents: '/service-provider/verification',
    services: '/service-provider/services',
    submit: '/service-provider/dashboard'
  }
};

const homePaths: Record<MailRole, string> = {
  family: '/family/approval',
  'service-provider': '/service-provider/dashboard'
};

const stepLink = (uiOrigin: string, role: MailRole, key: OnboardingNextStep['key']) =>
  `${uiOrigin}${stepPaths[role][key] ?? homePaths[role]}`;

const profileFieldNames: Record<MailLocale, Record<MissingProfileField, string>> = {
  en: {
    photo: 'your photo',
    firstName: 'your first name',
    lastName: 'your last name',
    phoneNumber: 'your phone number',
    location: 'your location',
    shortBio: 'a short introduction'
  },
  fr: {
    photo: 'votre photo',
    firstName: 'votre prénom',
    lastName: 'votre nom de famille',
    phoneNumber: 'votre numéro de téléphone',
    location: 'votre emplacement',
    shortBio: 'une courte présentation'
  }
};

const stepCopy: Record<
  MailLocale,
  (role: MailRole, step: OnboardingNextStep) => { line: string; button: string }
> = {
  en: (role, step) => {
    switch (step.key) {
      case 'location':
        return {
          line: 'Add your home location so we can show you vetted helpers nearby. Helpers searching on Poppynz see your city, not your address.',
          button: 'Add my location'
        };
      case 'needs':
        return {
          line: "Tell us what help you're looking for, like after-school pickup or meal prep.",
          button: 'Choose services'
        };
      case 'profile':
        return {
          line: `Finish your profile so families get a feel for you. Still missing: ${listOf(
            step.missingFields.map((field) => profileFieldNames.en[field]),
            'en'
          )}.`,
          button: 'Finish my profile'
        };
      case 'documents':
        return step.safetyCheckOnly && role === 'family'
          ? {
              line: 'Upload your vulnerable sector check from your local police service.',
              button: 'Upload my safety check'
            }
          : {
              line: `Upload what we still need: ${documentNames.en(step.missing)} (${step.submitted} of ${step.total} submitted).${
                role === 'service-provider' ? ' Your documents are never shown to families.' : ''
              }`,
              button: 'Upload documents'
            };
      case 'services':
        return {
          line: 'Choose the help you offer and what you charge.',
          button: 'Set services & rates'
        };
      case 'submit':
        return {
          line: "Everything's in. Submit your profile and our team will review it.",
          button: 'Submit for review'
        };
    }
  },
  fr: (role, step) => {
    switch (step.key) {
      case 'location':
        return {
          line: 'Ajoutez l’emplacement de votre domicile pour que nous puissions vous présenter des aidant(e)s vérifié(e)s à proximité. Les aidant(e)s qui font une recherche sur Poppynz voient votre ville, pas votre adresse.',
          button: 'Ajouter mon emplacement'
        };
      case 'needs':
        return {
          line: 'Dites-nous quelle aide vous recherchez, comme la sortie d’école ou la préparation de repas.',
          button: 'Choisir des services'
        };
      case 'profile':
        return {
          line: `Terminez votre profil pour que les familles apprennent à vous connaître. Il manque encore : ${listOf(
            step.missingFields.map((field) => profileFieldNames.fr[field]),
            'fr'
          )}.`,
          button: 'Terminer mon profil'
        };
      case 'documents':
        return step.safetyCheckOnly && role === 'family'
          ? {
              line: 'Téléversez votre vérification des antécédents pour le secteur vulnérable, obtenue auprès de votre service de police local.',
              button: 'Téléverser ma vérification'
            }
          : {
              line: `Téléversez ce qu’il nous manque : ${documentNames.fr(step.missing)} (${step.submitted} sur ${step.total} soumis).${
                role === 'service-provider'
                  ? ' Vos documents ne sont jamais montrés aux familles.'
                  : ''
              }`,
              button: 'Téléverser mes documents'
            };
      case 'services':
        return {
          line: 'Choisissez l’aide que vous offrez et vos tarifs.',
          button: 'Définir mes services et tarifs'
        };
      case 'submit':
        return {
          line: 'Tout y est. Soumettez votre profil et notre équipe l’examinera.',
          button: 'Soumettre pour examen'
        };
    }
  }
};

// --- reminders ---------------------------------------------------------------

type ReminderFacts = { done: number; total: number; remaining: number; percent: number };
/** The paragraphs around the "Your next step: …" sentence and its button. */
type ReminderText = {
  subject: string;
  preview: string;
  before: ReadonlyArray<string>;
  after: ReadonlyArray<string>;
};

const stepsEn = (count: number) => (count === 1 ? '1 step' : `${count} steps`);
const stepsFr = (count: number) => (count === 1 ? '1 étape' : `${count} étapes`);

const nextStepLine: Record<MailLocale, (line: string) => string> = {
  en: (line) => `Your next step: ${line}`,
  fr: (line) => `Votre prochaine étape : ${line}`
};

const reminderCopy: Record<
  MailLocale,
  Record<
    MailRole,
    Record<Exclude<OnboardingReminderKind, 'ready'>, (facts: ReminderFacts) => ReminderText>
  >
> = {
  en: {
    family: {
      first: ({ done, total }) => ({
        subject: "You're one step closer to finding a helper",
        preview: "Here's what's left on your Poppynz profile.",
        before: [
          done > 0
            ? `Thanks for starting your Poppynz profile. You've finished ${done} of ${total} steps.`
            : 'Thanks for starting your Poppynz profile.'
        ],
        after: []
      }),
      second: ({ remaining }) => ({
        subject: "Helpers near you can't see your family yet",
        preview: `${stepsEn(remaining)} left before our team can review your profile.`,
        before: [
          'On Poppynz, safety runs both ways. Every helper is identity- and background-checked, and helpers only see families who have completed their safety check too.',
          "Your profile isn't visible yet."
        ],
        after: ['Questions? Just reply to this email.']
      }),
      last: () => ({
        subject: 'Still looking for help at home?',
        preview: 'Your profile is saved and waiting.',
        before: ['Your Poppynz profile is saved, so you can pick up right where you left off.'],
        after: [
          "If now isn't the right time, no problem. We won't send more reminders, and your profile will be here when you're ready."
        ]
      })
    },
    'service-provider': {
      first: ({ percent }) => ({
        subject:
          percent > 0 ? `Your Poppynz profile is ${percent}% ready` : 'Finish your Poppynz profile',
        preview: 'Finish it and families nearby can start finding you.',
        before: [
          percent > 0
            ? `Your profile is ${percent}% ready. Once it's approved, families near you can find you and send you requests.`
            : 'Once your profile is approved, families near you can find you and send you requests.'
        ],
        after: []
      }),
      second: ({ remaining }) => ({
        subject: 'Families near you are looking for help',
        preview: `You're ${stepsEn(remaining)} away from being ready for review.`,
        before: [
          'Families on Poppynz only see helpers who are verified, which is why they trust the helpers they find here.',
          `You're ${stepsEn(remaining)} away from being ready for review.`
        ],
        after: ["Stuck on a document? Reply to this email and we'll help."]
      }),
      last: () => ({
        subject: 'Your Poppynz profile is waiting for you',
        preview: 'Pick up right where you left off.',
        before: ["Everything you've added is saved."],
        after: ["This is our last reminder. Your profile will be here whenever you're ready."]
      })
    }
  },
  fr: {
    family: {
      first: ({ done, total }) => ({
        subject: 'Un pas de plus vers l’aide qu’il vous faut',
        preview: 'Voici ce qu’il reste à faire dans votre profil Poppynz.',
        before: [
          done > 0
            ? `Merci d’avoir commencé votre profil Poppynz. Vous avez terminé ${done} ${done === 1 ? 'étape' : 'étapes'} sur ${total}.`
            : 'Merci d’avoir commencé votre profil Poppynz.'
        ],
        after: []
      }),
      second: ({ remaining }) => ({
        subject: 'Les aidant(e)s près de chez vous ne voient pas encore votre famille',
        preview: `Encore ${stepsFr(remaining)} avant que notre équipe puisse examiner votre profil.`,
        before: [
          'Sur Poppynz, la sécurité va dans les deux sens. L’identité et les antécédents de chaque aidant(e) sont vérifiés, et les aidant(e)s ne voient que les familles qui ont aussi complété leur vérification de sécurité.',
          'Votre profil n’est pas encore visible.'
        ],
        after: ['Des questions? Répondez simplement à ce courriel.']
      }),
      last: () => ({
        subject: 'Vous cherchez toujours de l’aide à la maison?',
        preview: 'Votre profil est enregistré et vous attend.',
        before: [
          'Votre profil Poppynz est enregistré : vous pouvez reprendre là où vous vous êtes arrêté(e).'
        ],
        after: [
          'Si ce n’est pas le bon moment, aucun problème. Nous n’enverrons plus de rappels, et votre profil sera là quand vous voudrez le reprendre.'
        ]
      })
    },
    'service-provider': {
      first: ({ percent }) => ({
        subject:
          percent > 0
            ? `Votre profil Poppynz est prêt à ${percent} %`
            : 'Terminez votre profil Poppynz',
        preview: 'Terminez-le pour que les familles à proximité puissent vous trouver.',
        before: [
          percent > 0
            ? `Votre profil est prêt à ${percent} %. Une fois qu’il sera approuvé, les familles près de chez vous pourront vous trouver et vous envoyer des demandes.`
            : 'Une fois votre profil approuvé, les familles près de chez vous pourront vous trouver et vous envoyer des demandes.'
        ],
        after: []
      }),
      second: ({ remaining }) => ({
        subject: 'Des familles près de chez vous cherchent de l’aide',
        preview: `Encore ${stepsFr(remaining)} avant l’examen de votre profil.`,
        before: [
          'Sur Poppynz, les familles ne voient que des aidant(e)s vérifié(e)s : c’est pourquoi elles font confiance aux personnes qu’elles y trouvent.',
          `Il vous reste ${stepsFr(remaining)} avant l’examen de votre profil.`
        ],
        after: ['Un document vous pose problème? Répondez à ce courriel et nous vous aiderons.']
      }),
      last: () => ({
        subject: 'Votre profil Poppynz vous attend',
        preview: 'Reprenez là où vous vous êtes arrêté(e).',
        before: ['Tout ce que vous avez ajouté est enregistré.'],
        after: [
          'Ceci est notre dernier rappel. Votre profil sera là quand vous voudrez le reprendre.'
        ]
      })
    }
  }
};

/** Helpers only: everything is in, "Submit for review" was not pressed. */
const readyCopy: Record<MailLocale, ReminderText> = {
  en: {
    subject: "You're ready — submit your profile for review",
    preview: 'One click and our team takes it from here.',
    before: [
      'Your profile, documents and services are all in. The last step is to submit them for review.'
    ],
    after: ["We'll email you as soon as the review is done."]
  },
  fr: {
    subject: 'Tout est prêt — soumettez votre profil pour examen',
    preview: 'Un clic et notre équipe s’occupe du reste.',
    before: [
      'Votre profil, vos documents et vos services sont complets. Il ne reste qu’à les soumettre pour examen.'
    ],
    after: ['Nous vous écrirons dès que l’examen sera terminé.']
  }
};

/** CASL: who is writing, how to reach them, and a working way out. */
const reminderFooter: Record<MailLocale, { why: string; unsubscribe: string; sender: string }> = {
  en: {
    why: "You're getting this reminder because you started a profile on Poppynz.",
    unsubscribe: 'Unsubscribe from reminders',
    sender:
      'Full St3am Ahead Inc. (Poppynz), 200 Bay Street, Suite 1200, Office 1338, Toronto, ON M5J 2J2 · support@poppynz.com'
  },
  fr: {
    why: 'Vous recevez ce rappel parce que vous avez commencé un profil sur Poppynz.',
    unsubscribe: 'Se désabonner des rappels',
    sender:
      'Full St3am Ahead Inc. (Poppynz), 200, rue Bay, bureau 1200, local 1338, Toronto (Ontario) M5J 2J2 · support@poppynz.com'
  }
};

export const onboardingReminderMail = (mail: {
  kind: OnboardingReminderKind;
  name: string | null;
  role: MailRole;
  step: OnboardingNextStep;
  /** Steps finished, out of all of them including submitting for review. */
  done: number;
  total: number;
  uiOrigin: string;
  /** The page with the unsubscribe button. */
  unsubscribeLink: string;
  /** Where mail apps post their one-click unsubscribe (RFC 8058). */
  unsubscribePostUrl: string;
  locale?: MailLocale;
}): MailContent => {
  const locale = mail.locale ?? defaultMailLocale;
  const copy =
    mail.kind === 'ready'
      ? readyCopy[locale]
      : reminderCopy[locale][mail.role][mail.kind]({
          done: mail.done,
          total: mail.total,
          remaining: mail.total - mail.done,
          // The dashboard's percentage: submitting is not one of its steps.
          percent: Math.round((mail.done / (mail.total - 1)) * 100)
        });
  const step = stepCopy[locale](mail.role, mail.step);
  const link = stepLink(mail.uiOrigin, mail.role, mail.step.key);
  const footer = reminderFooter[locale];
  const before = [
    greetings[locale](mail.name),
    ...copy.before,
    ...(mail.kind === 'ready' ? [] : [nextStepLine[locale](step.line)])
  ];
  const after = copy.after;
  return {
    subject: copy.subject,
    html: layout(
      before.map((text) => paragraph(escapeHtml(text))).join('') +
        button(link, step.button) +
        after.map((text) => paragraph(escapeHtml(text))).join('') +
        signatureHtml(locale),
      locale,
      {
        preview: copy.preview,
        footerHtml: `${escapeHtml(footer.why)} <a href="${escapeHtml(mail.unsubscribeLink)}" style="color:#78716c;">${footer.unsubscribe}</a><br />${footer.sender}`
      }
    ),
    text: [
      before.join('\n\n'),
      labelled[locale](step.button, link),
      ...after,
      signatureText(locale),
      `--\n${footer.why}\n${labelled[locale](footer.unsubscribe, mail.unsubscribeLink)}\n${footer.sender}`
    ].join('\n\n'),
    headers: {
      'List-Unsubscribe': `<${mail.unsubscribePostUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'
    }
  };
};

// --- document status ---------------------------------------------------------

/** Why a document was refused. The documents page shows the same sentences
 * (apps/web messages `doc_rejection_*`); `other` is the admin's own words. */
export const documentRejectionReason = (input: {
  code: DocumentRejectionCode | null;
  text: string;
  documentName: string;
  validityMonths: number;
  locale: MailLocale;
}): string => {
  const { documentName: name, validityMonths: months } = input;
  const fr = input.locale === 'fr';
  switch (input.code) {
    case 'unreadable':
      return fr
        ? 'L’image est floue ou coupée. Veuillez téléverser une photo ou une numérisation nette où les quatre coins sont visibles.'
        : 'The image is blurry or cut off. Please upload a clear photo or scan showing all four corners.';
    case 'expired':
      return fr
        ? 'Ce document est expiré. Veuillez en téléverser un à jour.'
        : 'This document has expired. Please upload a current one.';
    case 'wrong_document':
      return fr
        ? `Ce n’est pas le document dont nous avons besoin. Nous attendons : « ${name} ».`
        : `This isn't the document we need. We're looking for your ${name}.`;
    case 'name_mismatch':
      return fr
        ? 'Le nom sur ce document ne correspond pas à celui de votre profil. Veuillez vérifier le nom dans votre profil ou téléverser un document correspondant.'
        : "The name on this document doesn't match your profile. Please check your profile name or upload a matching document.";
    case 'too_old':
      return fr
        ? `Les vérifications d’antécédents doivent dater de moins de ${months} mois. Veuillez en téléverser une plus récente.`
        : `Record checks must be issued within the last ${months} months. Please upload a newer one.`;
    default:
      return input.text;
  }
};

const rejectedCopy: Record<
  MailLocale,
  {
    subject: (name: string) => string;
    intro: (name: string) => string;
    why: (reason: string) => string;
    button: (name: string) => string;
    rest: string;
  }
> = {
  en: {
    subject: (name) => `Action needed: please re-upload your ${name}`,
    intro: (name) => `We reviewed your ${name} and couldn't accept it.`,
    why: (reason) => `Why: ${reason}`,
    button: (name) => `Upload a new ${name}`,
    rest: 'Your other documents are still on file, so you only need to replace this one. Reply to this email if you have questions.'
  },
  fr: {
    subject: (name) => `Action requise : veuillez téléverser de nouveau « ${name} »`,
    intro: (name) =>
      `Nous avons examiné votre document « ${name} » et nous n’avons pas pu l’accepter.`,
    why: (reason) => `Raison : ${reason}`,
    button: () => 'Téléverser un nouveau document',
    rest: 'Vos autres documents sont toujours au dossier : vous n’avez que celui-ci à remplacer. Répondez à ce courriel si vous avez des questions.'
  }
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
  const copy = rejectedCopy[locale];
  const reason = documentRejectionReason({ ...mail, text: mail.reason, locale });
  const link = stepLink(mail.uiOrigin, mail.role, 'documents');
  const before = [greetings[locale](mail.name), copy.intro(mail.documentName), copy.why(reason)];
  const label = copy.button(mail.documentName);
  return {
    subject: copy.subject(mail.documentName),
    html: layout(
      before.map((text) => paragraph(escapeHtml(text))).join('') +
        button(link, label) +
        paragraph(escapeHtml(copy.rest)) +
        signatureHtml(locale),
      locale,
      { preview: reason }
    ),
    text: [
      before.join('\n\n'),
      labelled[locale](label, link),
      copy.rest,
      signatureText(locale)
    ].join('\n\n')
  };
};

/** What the applicant is told after "your document has been verified". */
export type AfterAcceptance =
  | { kind: 'next'; step: OnboardingNextStep }
  /** Submitted, every required document approved. */
  | { kind: 'final_review' }
  /** Submitted, other documents still with the team. */
  | { kind: 'in_review' }
  | { kind: 'approved' };

const acceptedCopy: Record<
  MailLocale,
  {
    subject: (names: ReadonlyArray<string>) => string;
    intro: (names: ReadonlyArray<string>) => string;
    next: (line: string) => string;
    status: Record<Exclude<AfterAcceptance['kind'], 'next'>, string>;
    button: string;
  }
> = {
  en: {
    subject: (names) =>
      names.length === 1
        ? `Your ${names[0]} has been verified`
        : `${names.length} of your documents have been verified`,
    intro: (names) =>
      `Good news: your ${documentNames.en(names)} ${names.length === 1 ? 'has' : 'have'} been verified.`,
    next: (line) => `Next: ${line}`,
    status: {
      final_review: 'That was your last document, so your profile is ready for final review.',
      in_review: "We're still reviewing your other documents.",
      approved: "Your profile is already approved, so there's nothing else you need to do."
    },
    button: 'Open my profile'
  },
  fr: {
    subject: (names) =>
      names.length === 1
        ? `Votre document « ${names[0]} » a été vérifié`
        : `${names.length} de vos documents ont été vérifiés`,
    intro: (names) =>
      names.length === 1
        ? `Bonne nouvelle : votre document ${documentNames.fr(names)} a été vérifié.`
        : `Bonne nouvelle : vos documents ${documentNames.fr(names)} ont été vérifiés.`,
    next: (line) => `Prochaine étape : ${line}`,
    status: {
      final_review: 'C’était votre dernier document : votre profil est prêt pour l’examen final.',
      in_review: 'Nous examinons toujours vos autres documents.',
      approved: 'Votre profil est déjà approuvé : vous n’avez rien d’autre à faire.'
    },
    button: 'Ouvrir mon profil'
  }
};

export const documentsAcceptedMail = (mail: {
  name: string | null;
  role: MailRole;
  documentNames: ReadonlyArray<string>;
  after: AfterAcceptance;
  uiOrigin: string;
  locale?: MailLocale;
}): MailContent => {
  const locale = mail.locale ?? defaultMailLocale;
  const copy = acceptedCopy[locale];
  const step = mail.after.kind === 'next' ? mail.after.step : null;
  const stepText = step ? stepCopy[locale](mail.role, step) : null;
  const remaining =
    mail.after.kind === 'next' ? copy.next(stepText!.line) : copy.status[mail.after.kind];
  const label = stepText?.button ?? copy.button;
  const link = step
    ? stepLink(mail.uiOrigin, mail.role, step.key)
    : `${mail.uiOrigin}${homePaths[mail.role]}`;
  const before = [greetings[locale](mail.name), copy.intro(mail.documentNames), remaining];
  return {
    subject: copy.subject(mail.documentNames),
    html: layout(
      before.map((text) => paragraph(escapeHtml(text))).join('') +
        button(link, label) +
        signatureHtml(locale),
      locale,
      { preview: remaining }
    ),
    text: [before.join('\n\n'), labelled[locale](label, link), signatureText(locale)].join('\n\n')
  };
};

import type { OnboardingCopy } from './onboarding-copy';

/**
 * French copy for the onboarding mails: the English in onboarding.en.ts,
 * translated. Same rules: keep the {variables} and the "[{button}]" line.
 *
 * {doc_name} arrives already in « », so don't add quotes around it.
 */
export const onboardingCopyFr: OnboardingCopy = {
  signature: {
    signOff: 'Avec du café et beaucoup d’amour,',
    name: 'Kay Ginsburg',
    title: 'Founder, CEO'
  },

  reminderFooter: {
    why: 'Vous recevez ce rappel parce que vous avez commencé un profil sur Poppynz.',
    unsubscribe: 'Se désabonner des rappels',
    sender:
      'Full St3am Ahead Inc. (Poppynz), 200, rue Bay, bureau 1200, local 1338, Toronto (Ontario) M5J 2J2 · support@poppynz.com'
  },

  profileFields: {
    photo: 'votre photo',
    firstName: 'votre prénom',
    lastName: 'votre nom de famille',
    phoneNumber: 'votre numéro de téléphone',
    location: 'votre emplacement',
    shortBio: 'une courte présentation'
  },

  steps: {
    family: {
      location: {
        line: 'Ajoutez votre secteur pour que nous puissions vous présenter des aidant(e)s vérifié(e)s à proximité. Les aidant(e)s qui font une recherche sur Poppynz voient votre ville, jamais votre adresse.',
        button: 'Ajouter mon emplacement',
        minutes: 2
      },
      needs: {
        line: 'Dites-nous quelle aide vous recherchez, comme la sortie d’école ou la préparation de repas.',
        button: 'Choisir des services',
        minutes: 5
      },
      safety_check: {
        line: 'Téléversez votre vérification des antécédents pour le secteur vulnérable, obtenue auprès de votre service de police local.',
        button: 'Téléverser ma vérification',
        minutes: 10
      },
      documents: {
        line: 'Téléversez ce qu’il nous manque : {missing_documents} ({docs_done} sur {docs_total} soumis).',
        button: 'Téléverser mes documents',
        minutes: 15
      },
      submit: {
        line: 'Tout y est. Soumettez votre profil et notre équipe l’examinera.',
        button: 'Soumettre pour examen',
        minutes: 2
      }
    },
    'service-provider': {
      profile: {
        line: 'Ajoutez {missing_fields} pour que les familles apprennent à vous connaître.',
        button: 'Terminer mon profil',
        minutes: 10
      },
      services: {
        line: 'Choisissez l’aide que vous offrez et vos tarifs.',
        button: 'Définir mes services et tarifs',
        minutes: 10
      },
      documents: {
        line: 'Téléversez {missing_documents} ({docs_done} sur {docs_total} soumis). Vos documents ne sont jamais montrés aux familles.',
        button: 'Téléverser mes documents',
        minutes: 15
      },
      submit: {
        line: 'Tout y est. Soumettez votre profil et notre équipe l’examinera.',
        button: 'Soumettre pour examen',
        minutes: 2
      },
      vetting: {
        line: 'Demandez à deux aidant(e)s, ou à une famille et un(e) aidant(e), de vous recommander, ou rencontrez notre équipe lors d’un court appel vidéo.',
        button: 'Demander des recommandations',
        minutes: 5
      },
      payouts: {
        line: 'Ajoutez vos coordonnées bancaires pour être payé(e) pour votre travail.',
        button: 'Configurer les versements',
        minutes: 10
      }
    }
  },

  reminders: {
    family: {
      first: {
        subject: 'Un pas de plus vers l’aide qu’il vous faut',
        preview: 'Voici ce qu’il reste à faire dans votre profil Poppynz.',
        body: [
          { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
          {
            count: 'done_count',
            zero: 'Merci d’avoir commencé votre profil Poppynz.',
            one: 'Merci d’avoir commencé votre profil Poppynz. Vous avez terminé {done_count} étape sur {total_count}.',
            other:
              'Merci d’avoir commencé votre profil Poppynz. Vous avez terminé {done_count} étapes sur {total_count}.'
          },
          'Votre prochaine étape : {step_line}',
          '[{button}]',
          {
            count: 'minutes',
            one: 'Cela prend environ une minute.',
            other: 'Cela prend environ {minutes} minutes.'
          }
        ]
      },
      second: {
        subject: 'Les aidant(e)s près de chez vous ne voient pas encore votre famille',
        preview: {
          count: 'remaining',
          one: 'Il vous reste une étape avant d’être visible.',
          other: 'Il vous reste {remaining} étapes avant d’être visible.'
        },
        body: [
          { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
          'Sur Poppynz, la sécurité va dans les deux sens. L’identité et les antécédents de chaque aidant(e) sont vérifiés, et les aidant(e)s ne voient que les familles qui ont aussi complété leur vérification de sécurité.',
          'Votre profil n’est pas encore visible. Votre prochaine étape : {step_line}',
          '[{button}]',
          'Des questions? Répondez simplement à ce courriel.'
        ]
      },
      last: {
        subject: 'Vous cherchez toujours de l’aide à la maison?',
        preview: 'Votre profil est enregistré et vous attend.',
        body: [
          { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
          'Votre profil Poppynz est enregistré : vous pouvez reprendre là où vous vous êtes arrêté(e).',
          'Votre prochaine étape : {step_line}',
          '[{button}]',
          'Si ce n’est pas le bon moment, aucun problème. Nous n’enverrons plus de rappels, et votre profil sera là quand vous voudrez le reprendre.'
        ]
      }
    },
    'service-provider': {
      first: {
        subject: {
          count: 'percent',
          zero: 'Terminez votre profil Poppynz',
          one: 'Votre profil Poppynz est prêt à {percent} %',
          other: 'Votre profil Poppynz est prêt à {percent} %'
        },
        preview: 'Terminez-le pour que les familles à proximité puissent vous trouver.',
        body: [
          { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
          {
            count: 'percent',
            zero: 'Une fois votre profil approuvé, les familles près de chez vous pourront vous trouver et vous envoyer des demandes.',
            one: 'Votre profil est prêt à {percent} %. Une fois qu’il sera approuvé, les familles près de chez vous pourront vous trouver et vous envoyer des demandes.',
            other:
              'Votre profil est prêt à {percent} %. Une fois qu’il sera approuvé, les familles près de chez vous pourront vous trouver et vous envoyer des demandes.'
          },
          'Votre prochaine étape : {step_line}',
          '[{button}]'
        ]
      },
      second: {
        subject: 'Des familles près de chez vous cherchent de l’aide',
        preview: {
          count: 'remaining',
          one: 'Plus qu’une étape avant d’être visible.',
          other: 'Plus que {remaining} étapes avant d’être visible.'
        },
        body: [
          { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
          'Sur Poppynz, les familles ne voient que des aidant(e)s vérifié(e)s : c’est pourquoi elles font confiance aux personnes qu’elles y trouvent.',
          {
            count: 'remaining',
            one: 'Plus qu’une étape. Votre prochaine étape : {step_line}',
            other: 'Plus que {remaining} étapes. Votre prochaine étape : {step_line}'
          },
          '[{button}]',
          'Un document vous pose problème? Répondez à ce courriel et nous vous aiderons.'
        ]
      },
      last: {
        subject: 'Votre profil Poppynz vous attend',
        preview: 'Reprenez là où vous vous êtes arrêté(e).',
        body: [
          { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
          'Tout ce que vous avez ajouté est enregistré. Votre prochaine étape : {step_line}',
          '[{button}]',
          'Ceci est notre dernier rappel. Votre profil sera là quand vous voudrez le reprendre.'
        ]
      },
      ready: {
        subject: 'Tout est prêt — soumettez votre profil pour examen',
        preview: 'Un clic et notre équipe s’occupe du reste.',
        body: [
          { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
          'Votre profil, vos documents et vos services sont complets. Il ne reste qu’à les soumettre pour examen.',
          '[{button}]',
          'Nous vous écrirons dès que l’examen sera terminé.'
        ]
      }
    }
  },

  documentRejected: {
    subject: 'Action requise : veuillez téléverser de nouveau votre document {doc_name}',
    preview: '{reason_short}',
    body: [
      { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
      'Nous avons examiné votre document {doc_name} et nous n’avons pas pu l’accepter.',
      'Raison : {reason_line}',
      '[Téléverser un nouveau document]',
      'Vos autres documents sont toujours au dossier : vous n’avez que celui-ci à remplacer. Répondez à ce courriel si vous avez des questions.'
    ]
  },

  rejectionReasons: {
    unreadable: {
      line: 'L’image est floue ou coupée. Veuillez téléverser une photo ou une numérisation nette où les quatre coins sont visibles.',
      short: 'L’image est floue ou coupée.'
    },
    expired: {
      line: 'Ce document est expiré. Veuillez en téléverser un à jour.',
      short: 'Ce document est expiré.'
    },
    wrong_document: {
      line: 'Ce n’est pas le document dont nous avons besoin. Nous attendons : {doc_name}.',
      short: 'Ce n’est pas le document dont nous avons besoin.'
    },
    name_mismatch: {
      line: 'Le nom sur ce document ne correspond pas à celui de votre profil. Veuillez vérifier le nom dans votre profil ou téléverser un document correspondant.',
      short: 'Le nom sur ce document ne correspond pas à celui de votre profil.'
    },
    too_old: {
      line: 'Les vérifications d’antécédents doivent dater de moins de {months} mois. Veuillez en téléverser une plus récente.',
      short: 'Les vérifications d’antécédents doivent dater de moins de {months} mois.'
    }
  },

  documentAccepted: {
    subject: {
      count: 'doc_count',
      one: 'Votre document {doc_name} a été vérifié',
      other: '{doc_count} de vos documents ont été vérifiés'
    },
    preview: '{remaining_text}',
    body: [
      { if: 'first_name', then: 'Bonjour {first_name},', else: 'Bonjour,' },
      {
        count: 'doc_count',
        one: 'Bonne nouvelle : votre document {doc_name} a été vérifié.',
        other: 'Bonne nouvelle : vos documents {doc_name} ont été vérifiés.'
      },
      '{remaining_text}',
      '[{button}]'
    ],
    remaining: {
      next: 'Prochaine étape : {step_line}',
      final_review: 'C’était votre dernier document : votre profil est prêt pour l’examen final.',
      in_review: 'Nous examinons toujours vos autres documents.',
      approved: 'Votre profil est déjà approuvé : vous n’avez rien d’autre à faire.'
    },
    button: 'Ouvrir mon profil'
  }
};

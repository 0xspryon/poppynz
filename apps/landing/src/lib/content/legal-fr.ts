import type { LegalDoc } from "./legal";

/**
 * French text of the three legal documents, kept section for section with legal-en.ts (the
 * numbering must match: the Service Agreement points at section 10 of the Terms). Like the rest
 * of the site's French copy, strings use U+00A0 no-break spaces inside guillemets and before
 * ":", ";", "?", "!" and "%".
 */

const UPDATED = "11 décembre 2026";
const ADDRESS = "200, rue Bay, bureau 1200, local 1338, Toronto (Ontario) M5J 2J2";

export const privacyFr: LegalDoc = {
  title: "Politique de confidentialité",
  intro:
    "Comment Full St3am Ahead Inc., faisant affaire sous le nom Poppynz, recueille, utilise, communique et protège vos renseignements personnels lorsque vous utilisez le site et l’application Poppynz.",
  note: `Dernière mise à jour : ${UPDATED}`,
  sections: [
    {
      n: "1",
      title: "Qui nous sommes et portée de la politique",
      items: [
        `Full St3am Ahead Inc., faisant affaire sous le nom Poppynz (« Poppynz », « nous » ou « notre »), est une entreprise canadienne située au ${ADDRESS}.`,
        "La présente politique explique comment nous traitons les renseignements personnels par l’intermédiaire du site Web, des applications Web et mobiles, des communications et des services connexes de Poppynz (la « Plateforme »). Elle s’applique aux familles et clients, aux aides familiales, aux garderies, aux personnes inscrites à notre liste d’intérêt pour les garderies ou à notre infolettre, ainsi qu’aux visiteurs.",
        "Nous traitons les renseignements personnels conformément à la Loi sur la protection des renseignements personnels et les documents électroniques (LPRPDE), aux lois provinciales applicables (notamment la Loi sur la protection des renseignements personnels dans le secteur privé du Québec) et, lorsqu’elles s’appliquent, aux lois d’autres territoires, comme les lois des États américains.",
        "La présente politique ne vise pas les pratiques des garderies, des autres utilisateurs ou des services tiers avec lesquels vous traitez directement. Leurs propres politiques s’appliquent.",
      ],
    },
    {
      n: "2",
      title: "Notre responsable de la protection des renseignements personnels",
      lead: `Notre responsable de la protection des renseignements personnels veille au respect de la présente politique et des lois sur la protection de la vie privée. Vous pouvez le joindre à support@poppynz.com (objet : « Responsable de la protection des renseignements personnels ») ou par la poste : Responsable de la protection des renseignements personnels, Full St3am Ahead Inc., ${ADDRESS}.`,
    },
    {
      n: "3",
      title: "Renseignements que nous recueillons",
      subs: [
        {
          title: "Renseignements que vous nous fournissez",
          items: [
            "Compte et coordonnées : nom, adresse courriel, numéro de téléphone, code postal, adresse, langue et mot de passe.",
            "Profil : photo, biographie, expérience, services offerts ou recherchés, tarifs, disponibilités, langues et évaluations que vous rédigez.",
            "Identité et vérifications (aides familiales) : pièce d’identité délivrée par un gouvernement, photos servant à confirmer l’identité, vérifications du casier judiciaire et des antécédents en vue d’un travail auprès de personnes vulnérables, certificats de secourisme et autres, références et recommandations, et notes des appels d’accueil.",
            "Ménage et soins (familles) : renseignements sur les enfants, les adultes à charge et les animaux dont vous avez la charge, allergies, considérations médicales ou comportementales, routines, instructions d’accès et personnes à joindre en cas d’urgence. Ne communiquez que ce dont l’aide familiale a besoin pour offrir des soins sécuritaires.",
            "Contrats et réservations : services, horaires, tarifs, séances supplémentaires, annulations, signalements, différends et signatures électroniques enregistrées lorsque vous signez une entente.",
            "Paiement : les données de carte sont recueillies et conservées par notre fournisseur de paiement, Stripe, et ne sont jamais conservées sur nos serveurs. Pour les versements aux aides familiales, Stripe recueille les renseignements bancaires et fiscaux exigés par la loi.",
            "Messages et soutien : messages envoyés par la Plateforme, courriels et renseignements fournis lorsque vous communiquez avec le soutien.",
            "Garderies : nom, adresse, détails du permis, places disponibles et coordonnées de la garderie et, pour la liste d’intérêt, votre code postal, le nombre d’enfants et la date de début souhaitée.",
          ],
        },
        {
          title: "Renseignements recueillis automatiquement",
          items: [
            "Appareil et journaux : adresse IP, type de navigateur et d’appareil, système d’exploitation, pages consultées, dates et heures, et journaux d’erreurs.",
            "Emplacement : votre emplacement approximatif, à partir de votre code postal ou de votre adresse, pour afficher les aides familiales ou les familles à proximité. Nous ne recueillons l’emplacement précis de votre appareil que si vous l’autorisez.",
            "Témoins : nous utilisons les témoins nécessaires pour maintenir votre session, protéger la Plateforme et mémoriser votre langue. Voir la section 9.",
          ],
        },
        {
          title: "Renseignements provenant d’autres sources",
          items: [
            "Notre fournisseur de vérification des antécédents (Credibled) nous transmet l’état et les résultats des vérifications auxquelles l’aide familiale a consenti.",
            "Stripe nous indique si les paiements, remboursements et versements ont réussi.",
            "D’autres utilisateurs peuvent nous transmettre des évaluations, des signalements, des recommandations ou des références à votre sujet.",
          ],
        },
      ],
    },
    {
      n: "4",
      title: "Enfants et adultes à charge",
      items: [
        "La Plateforme s’adresse aux adultes. Vous devez avoir au moins 18 ans pour créer un compte. Nous ne recueillons pas sciemment de renseignements personnels directement auprès d’enfants.",
        "Les familles fournissent des renseignements sur les enfants et les adultes à charge dont elles s’occupent. Ce faisant, vous confirmez avoir le pouvoir de les communiquer, à titre de parent, de tuteur ou de représentant autorisé.",
        "Nous utilisons ces renseignements uniquement pour organiser et offrir les soins, ne les rendons visibles qu’aux aides familiales avec qui vous travaillez et à notre personnel autorisé, et les supprimons comme le décrit la section 10.",
      ],
    },
    {
      n: "5",
      title: "Comment nous utilisons vos renseignements",
      items: [
        "Créer et gérer les comptes et vérifier l’identité.",
        "Vérifier les aides familiales, notamment leur identité, leurs antécédents et leurs titres de compétence, et afficher les badges de vérification.",
        "Mettre en relation les familles avec des aides familiales et des garderies, y compris les résultats de recherche selon l’emplacement.",
        "Conclure, signer et conserver les ententes de service, les réservations et les séances supplémentaires.",
        "Traiter les paiements, les autorisations de carte, les remboursements et les versements, et prévenir la fraude et les rétrofacturations.",
        "Envoyer des messages transactionnels, comme les confirmations, reçus, rappels et avis de sécurité.",
        "Offrir du soutien, enquêter sur les signalements et les différends, et assurer la sécurité des utilisateurs.",
        "Maintenir, sécuriser, corriger et améliorer la Plateforme.",
        "Envoyer des infolettres ou des messages promotionnels si vous avez accepté de les recevoir.",
        "Respecter nos obligations légales, fiscales, comptables et réglementaires, et établir ou défendre des droits en justice.",
      ],
    },
    {
      n: "6",
      title: "Consentement",
      items: [
        "Nous recueillons, utilisons et communiquons les renseignements personnels avec votre consentement, sauf lorsque la loi permet ou exige autrement.",
        "Nous demandons votre consentement exprès avant de recueillir des renseignements sensibles, comme les vérifications d’antécédents, les pièces d’identité et les renseignements de santé, et avant d’envoyer des messages promotionnels.",
        "Vous pouvez retirer votre consentement en tout temps, sous réserve des restrictions légales ou contractuelles, en communiquant avec nous. Si vous retirez votre consentement à l’égard de renseignements nécessaires à un service, par exemple la vérification d’une aide familiale, nous pourrions ne plus être en mesure d’offrir ce service.",
      ],
    },
    {
      n: "7",
      title: "Communication des renseignements",
      items: [
        "À d’autres utilisateurs : les familles peuvent voir le profil d’une aide familiale, notamment son nom, sa photo, son secteur, ses services, ses tarifs, ses évaluations et ses badges de vérification. Les aides familiales peuvent voir le profil des familles qui les contactent. L’adresse exacte et les détails du ménage ne sont communiqués qu’une fois une réservation ou un contrat en place, et seulement aux personnes concernées.",
        "À des fournisseurs de services qui agissent en notre nom et uniquement à cette fin, notamment pour les paiements (Stripe), la vérification des antécédents (Credibled), l’envoi de courriels (Resend), les cartes et l’emplacement (Google Maps), la prise de rendez-vous et les appels vidéo d’accueil (Calendly, Zoom), ainsi que l’hébergement et le stockage sécurisés. Ils doivent protéger les renseignements et ne peuvent pas les utiliser à leurs propres fins.",
        "Pour des raisons juridiques : lorsque la loi, une ordonnance judiciaire ou une demande légitime des autorités l’exige, ou lorsque c’est nécessaire pour protéger la sécurité d’un enfant, d’une personne vulnérable ou de toute autre personne.",
        "Dans le cadre d’une transaction commerciale : si nous participons à un financement, à une fusion, à une acquisition ou à une vente d’actifs, des renseignements peuvent être communiqués à l’autre partie sous réserve d’obligations de confidentialité et utilisés uniquement à cette fin.",
        "Avec votre consentement, dans tout autre cas.",
        "Nous ne vendons pas vos renseignements personnels et ne les communiquons pas à des tiers pour leur propre publicité.",
      ],
    },
    {
      n: "8",
      title: "Conservation hors de votre province ou du Canada",
      lead: "Certains de nos fournisseurs conservent ou traitent des renseignements hors de votre province ou du Canada, notamment aux États-Unis. Les renseignements y sont protégés par contrat, mais peuvent être accessibles aux tribunaux, aux forces de l’ordre et aux autorités de sécurité nationale en vertu des lois de ce pays. Avant de communiquer des renseignements personnels à l’extérieur du Québec, nous évaluons s’ils bénéficieront d’une protection adéquate, comme l’exige la loi québécoise.",
    },
    {
      n: "9",
      title: "Témoins et technologies semblables",
      items: [
        "Nous utilisons uniquement les témoins nécessaires au fonctionnement de la Plateforme : maintenir votre session, protéger votre compte, prévenir la fraude et mémoriser votre langue.",
        "Nous n’utilisons pas de témoins publicitaires ni de suivi intersites.",
        "Si nous ajoutons des témoins analytiques ou facultatifs à l’avenir, nous mettrons à jour la présente politique et demanderons votre consentement lorsque la loi l’exige. Nous respectons les signaux Global Privacy Control lorsque la loi l’exige.",
        "Vous pouvez bloquer les témoins dans les réglages de votre navigateur, mais certaines parties de la Plateforme, comme la connexion, pourraient ne plus fonctionner.",
      ],
    },
    {
      n: "10",
      title: "Durée de conservation",
      items: [
        "Nous conservons les renseignements personnels seulement le temps nécessaire aux fins décrites dans la présente politique, ou plus longtemps lorsque la loi l’exige.",
        "Compte et profil : tant que votre compte est ouvert, puis pendant une période limitée après sa fermeture pour régler les réservations, paiements, différends et signalements de sécurité en cours.",
        "Contrats, signatures, paiements et dossiers fiscaux : au moins six ans après la fin de l’année à laquelle ils se rapportent, comme l’exige la législation fiscale canadienne.",
        "Renseignements de vérification : tant que le compte de l’aide familiale est actif, puis seulement le temps nécessaire à des fins juridiques, de sécurité ou de règlement des différends.",
        "Lorsque les renseignements ne sont plus nécessaires, nous les détruisons ou les rendons anonymes.",
      ],
    },
    {
      n: "11",
      title: "Protection des renseignements",
      items: [
        "Nous appliquons des mesures de sécurité administratives, techniques et physiques adaptées à la sensibilité des renseignements, notamment le chiffrement en transit, des accès limités au personnel qui en a besoin et un stockage sécurisé des pièces d’identité et des documents de vérification.",
        "Aucun système n’est entièrement sûr. Utilisez un mot de passe robuste et avisez-nous sans délai à support@poppynz.com si vous croyez que votre compte a été compromis.",
        "Si un incident de confidentialité présente un risque réel de préjudice grave, nous aviserons les personnes concernées et les autorités de protection de la vie privée comme l’exige la loi.",
      ],
    },
    {
      n: "12",
      title: "Vos droits",
      items: [
        "Vous pouvez demander à consulter les renseignements personnels que nous détenons à votre sujet, à les faire corriger et à savoir comment ils ont été utilisés et communiqués.",
        "Vous pouvez retirer votre consentement, fermer votre compte et demander la suppression de vos renseignements, sous réserve de ce que la loi nous oblige à conserver.",
        "Lorsque la loi le prévoit, notamment au Québec, vous pouvez aussi demander une copie de vos renseignements dans un format technologique couramment utilisé, et demander que nous cessions de les diffuser ou que nous les désindexions.",
        "Pour faire une demande, écrivez à support@poppynz.com. Nous pourrions devoir confirmer votre identité. Nous répondrons dans un délai de 30 jours ou vous aviserons si nous avons besoin de plus de temps, comme la loi le permet.",
        "Si notre réponse ne vous satisfait pas, vous pouvez porter plainte auprès du Commissariat à la protection de la vie privée du Canada ou, s’il y a lieu, de l’autorité de votre province, comme la Commission d’accès à l’information du Québec.",
      ],
    },
    {
      n: "13",
      title: "Résidents des États-Unis",
      items: [
        "La Plateforme est offerte aux personnes qui se trouvent au Canada. Si vous résidez aux États-Unis et utilisez la Plateforme, la loi de votre État peut vous accorder des droits, comme celui de connaître, de consulter, de corriger et de supprimer vos renseignements personnels, et de vous opposer à leur vente, à leur communication à des fins de publicité ciblée ou au profilage.",
        "Nous ne vendons pas de renseignements personnels, ne les communiquons pas à des fins de publicité comportementale intercontextuelle et ne les utilisons pas pour un profilage produisant des effets juridiques ou d’importance semblable.",
        "Pour exercer un droit, écrivez à support@poppynz.com. Vous pouvez recourir à un mandataire autorisé. Nous ne vous traiterons pas de façon défavorable parce que vous exercez vos droits. Si nous refusons votre demande, vous pouvez faire appel en répondant à notre décision.",
      ],
    },
    {
      n: "14",
      title: "Traitement automatisé",
      lead: "Nous utilisons des outils automatisés pour trier les résultats de recherche, par exemple selon la distance et les disponibilités, et pour repérer les fraudes possibles. Nous ne prenons pas, sans intervention humaine, de décisions fondées exclusivement sur un traitement automatisé qui ont un effet juridique ou d’importance semblable sur vous. Vous pouvez nous interroger sur les renseignements et les principaux facteurs utilisés.",
    },
    {
      n: "15",
      title: "Messages promotionnels",
      lead: "Nous envoyons des infolettres et des messages promotionnels seulement avec votre consentement, conformément à la Loi canadienne anti-pourriel. Chaque message promotionnel comprend un moyen de vous désabonner. Vous continuerez de recevoir les messages transactionnels liés à votre compte, à vos réservations et à vos paiements.",
    },
    {
      n: "16",
      title: "Modifications de la présente politique",
      lead: "Nous pouvons mettre à jour la présente politique. Nous publierons la nouvelle version sur la Plateforme avec une nouvelle date de mise à jour et, pour les changements importants, nous vous aviserons par courriel ou dans l’application avant leur entrée en vigueur.",
    },
    {
      n: "17",
      title: "Nous joindre",
      lead: `Questions, demandes ou plaintes concernant la vie privée : Responsable de la protection des renseignements personnels, Full St3am Ahead Inc. (Poppynz), support@poppynz.com, ${ADDRESS}.`,
    },
  ],
};

export const termsFr: LegalDoc = {
  title: "Conditions d’utilisation et politique de paiement",
  intro:
    "L’entente qui vous lie à Full St3am Ahead Inc., faisant affaire sous le nom Poppynz, pour l’utilisation du site, de l’application et des fonctions de paiement de Poppynz.",
  note: `Dernière mise à jour : ${UPDATED}`,
  sections: [
    {
      n: "1",
      title: "Définitions",
      lead: "Les présentes conditions d’utilisation et politique de paiement (les « Conditions ») constituent une entente contraignante entre vous et Full St3am Ahead Inc., faisant affaire sous le nom Poppynz (« Poppynz », « nous » ou « notre »). Elles régissent votre utilisation du site Web, des applications, des communications, des fonctions de paiement, de la liste d’intérêt pour les garderies et des services connexes de Poppynz (la « Plateforme »). Poppynz est une place de marché. Sauf lorsque Poppynz conclut expressément un contrat de travail écrit distinct, Poppynz n’offre pas elle-même les services proposés sur la Plateforme.",
      items: [
        "« Réservation » désigne une demande de Services acceptée par la Plateforme, y compris un contrat de services récurrents et chaque séance prévue par celui-ci.",
        "« Frais de l’aide familiale » désigne le Tarif de l’aide familiale appliqué à la durée, à la portée ou au prix fixe confirmés d’une Réservation.",
        "« Tarif de l’aide familiale » désigne le tarif horaire, fixe ou autre établi par une Aide familiale et affiché avant la confirmation d’une Réservation.",
        "« Client » ou « Famille » désigne la personne qui demande, réserve, paie ou reçoit des Services par la Plateforme.",
        "« Câlins » désigne les unités de récompense du Club des huit bras. Les Câlins sont uniquement un incitatif promotionnel. Ils ne constituent ni de l’argent, ni un dépôt, ni une carte-cadeau, ni un produit à valeur stockée, ni un bien appartenant à un Utilisateur.",
        "« Club des huit bras » désigne le programme de récompenses de Poppynz décrit à l’article 28.",
        "« Garderie » désigne une garderie, un centre de la petite enfance, un service de garde en milieu familial ou une autre entreprise de garde inscrite à la Plateforme ou liée à celle-ci.",
        "« Aide familiale » désigne la personne qui offre des Services par la Plateforme. « Mom Helper » est une marque de Poppynz et n’exige pas que la personne soit une mère ni d’un genre particulier.",
        "« Entente de service » désigne l’entente écrite qu’un Client et une Aide familiale signent par la Plateforme pour des Services récurrents.",
        "« Services » désigne les services convenus entre un Client et une Aide familiale, comme la garde d’enfants, la préparation de repas, l’entretien ménager léger, le tutorat, les visites auprès d’aînés, la garde d’animaux et toute autre aide ménagère convenue.",
        "« Utilisateur » désigne tout Client, toute Aide familiale, toute Garderie ou toute autre personne qui utilise la Plateforme.",
      ],
    },
    {
      n: "2",
      title: "Acceptation et admissibilité",
      items: [
        "2.1 En créant un compte, en cochant une case d’acceptation, en confirmant une Réservation, en signant une Entente de service, en effectuant un achat ou en utilisant autrement la Plateforme, vous confirmez avoir lu et compris les présentes Conditions et notre politique de confidentialité, et vous les acceptez.",
        "2.2 Vous devez avoir au moins 18 ans et la capacité juridique de conclure un contrat. La personne qui agit pour une organisation confirme avoir le pouvoir de l’engager.",
        "2.3 Si vous n’acceptez pas les présentes Conditions, n’utilisez pas la Plateforme.",
        "2.4 Certaines fonctions sont assorties de conditions supplémentaires affichées au moment de leur utilisation. En cas de conflit, ces conditions supplémentaires s’appliquent uniquement à cette fonction, dans la mesure du conflit.",
      ],
    },
    {
      n: "3",
      title: "Rôle de la Plateforme",
      items: [
        "3.1 Poppynz fournit une technologie qui permet aux Utilisateurs de se trouver, de communiquer, de convenir de conditions et de payer des Services. Poppynz n’est pas partie à l’exécution des Services entre un Client et une Aide familiale ou une Garderie, sauf disposition expresse des présentes Conditions.",
        "3.2 Poppynz ne contrôle pas la manière dont une Aide familiale exécute les Services. Les Clients et les Aides familiales conviennent entre eux de la portée, du lieu, de l’horaire, des consignes, de la supervision et des conditions.",
        "3.3 Rien dans les présentes Conditions ne l’emporte sur la qualification juridique d’une relation. Le statut d’emploi, d’entrepreneur dépendant, de mandat, de même que le statut fiscal, de paie ou de permis, est déterminé par la loi applicable et les circonstances réelles, et non par les termes employés par les parties ou sur la Plateforme.",
        "3.4 La Plateforme n’est pas un service d’urgence, médical, de soins à domicile, infirmier ou de sécurité, et ne remplace pas les conseils ou soins d’un professionnel autorisé. En cas d’urgence, composez le 911.",
      ],
    },
    {
      n: "4",
      title: "Comptes et renseignements des utilisateurs",
      items: [
        "4.1 Vous devez fournir des renseignements exacts, à jour et complets, notamment sur votre identité, vos paiements, les services, votre ménage et vos coordonnées, et les tenir à jour.",
        "4.2 Vous êtes responsable de la sécurité de vos identifiants et de l’activité de votre compte. Avisez-nous sans délai à support@poppynz.com si vous soupçonnez un accès non autorisé.",
        "4.3 Vous ne pouvez pas usurper l’identité d’une personne, créer un compte pour quelqu’un sans autorisation, détenir des comptes frauduleux ou en double, ni céder votre compte sans notre autorisation écrite.",
        "4.4 Nous pouvons demander les renseignements raisonnablement nécessaires pour vérifier l’identité, l’admissibilité, les certificats, les modalités de paiement ou la conformité, et limiter certaines fonctions pendant la vérification.",
      ],
    },
    {
      n: "5",
      title: "Responsabilités des Aides familiales",
      items: [
        "5.1 L’Aide familiale doit décrire fidèlement son expérience, ses compétences, ses disponibilités, ses tarifs, ses certificats, ses limites et les Services qu’elle accepte et a le droit d’offrir.",
        "5.2 L’Aide familiale doit exécuter les Services acceptés avec soin, compétence, professionnalisme, ponctualité et respect, et suivre les consignes légitimes et raisonnables.",
        "5.3 L’Aide familiale doit obtenir et maintenir tout permis, inscription, formation, assurance, compte fiscal ou certificat exigé pour ses Services ou par la loi.",
        "5.4 L’Aide familiale ne doit pas accepter un travail qui dépasse ses compétences ou son autorisation, administrer un médicament sans instructions écrites claires du Client et sans la qualification exigée par la loi, offrir des services médicaux réglementés sans autorisation, transporter une personne sans entente préalable ni le permis et l’assurance exigés, ni laisser un enfant ou un adulte à charge sans la supervision convenue.",
        "5.5 Sauf disposition contraire de la loi ou d’une entente écrite distincte, l’Aide familiale est responsable de la déclaration de ses revenus, de ses déclarations fiscales, de ses versements, de ses assurances, de son équipement et de ses dépenses d’entreprise. Poppynz ne retient ni ne verse de cotisations au Régime de pensions du Canada, de cotisations d’assurance-emploi ni d’indemnités de vacances pour les Aides familiales qui utilisent la place de marché. Poppynz peut effectuer des retenues, déclarations ou versements lorsque la loi l’exige.",
        "5.6 Candidature à un emploi chez Poppynz. L’Aide familiale qui a fourni en moyenne au moins 20 heures de Services par semaine par la Plateforme pendant 26 semaines consécutives peut poser sa candidature à un poste d’employée chez Poppynz. Une semaine de cette période peut ne compter aucun Service sans interrompre la période ; cette semaine compte dans les 26 semaines, mais est exclue du calcul de la moyenne. Une semaine sans Services uniquement parce qu’un Client a annulé ne compte pas comme cette semaine d’absence. Les candidatures suivent le processus d’embauche distinct de Poppynz. L’admissibilité ne garantit ni entrevue, ni offre, ni emploi, ce que Poppynz décide à son entière discrétion. Tout emploi est régi uniquement par un contrat de travail écrit distinct, qui prévoit les retenues, les indemnités de vacances et les autres droits exigés par la loi.",
      ],
    },
    {
      n: "6",
      title: "Responsabilités des Clients et des Familles",
      items: [
        "6.1 Le Client est responsable de déterminer si une Aide familiale convient à ses besoins, notamment en consultant son profil, en communiquant ses attentes, en vérifiant ses titres et en menant toute entrevue ou vérification qu’il juge appropriée.",
        "6.2 Le Client doit fournir des renseignements complets et exacts sur les Services, le ménage, les enfants, les adultes à charge, les animaux, les allergies, les considérations médicales ou comportementales, les dangers, les instructions d’accès, les personnes à joindre en cas d’urgence et tout équipement nécessaire à des soins sécuritaires.",
        "6.3 Le Client doit offrir un milieu sécuritaire, légal et respectueux, exempt de discrimination et de harcèlement, et ne doit pas demander de travail illégal, dangereux, trompeur ou non divulgué.",
        "6.4 Le Client demeure responsable de ses obligations parentales, de tutelle, d’employeur domestique, de paie, fiscales, de santé et sécurité au travail, d’assurance et autres prévues par la loi. L’utilisation de la Plateforme ne transfère pas ces obligations à Poppynz.",
        "6.5 Le Client doit s’assurer qu’un adulte autorisé est présent au début et à la fin d’une Réservation, sauf entente expresse contraire entre les parties et si l’arrangement est légal.",
      ],
    },
    {
      n: "7",
      title: "Garderies et jumelage avec des garderies",
      items: [
        "7.1 Les Garderies sont seules responsables de l’exactitude et de la légalité de leurs annonces ainsi que des permis, approbations, effectifs, assurances, politiques et normes qu’exigent leurs activités.",
        "7.2 Poppynz peut offrir un service de liste d’intérêt, de jumelage, d’avis, de publicité ou de présentation. L’inscription à une liste d’intérêt ou un jumelage ne réserve ni ne garantit une place, une admission, un prix, une date de début, une subvention, un statut de permis ou une qualité de soins.",
        "7.3 Les Familles doivent elles-mêmes se renseigner sur une Garderie et conclure toute entente directement avec elle. Poppynz n’est pas responsable des décisions d’admission, de la disponibilité, des actes, des omissions ou des services d’une Garderie.",
        "7.4 Les frais de liste d’intérêt ou de publicité, leur fréquence de facturation, les taxes et le prix total sont affichés avant l’achat. Ces frais ne sont pas remboursables une fois le service commencé, sauf disposition contraire des présentes Conditions ou de la loi.",
      ],
    },
    {
      n: "8",
      title: "Réservations et ententes de service",
      items: [
        "8.1 Une Réservation est formée lorsque les Utilisateurs concernés en acceptent les détails par la Plateforme et que la Plateforme la confirme. La confirmation indique les détails alors disponibles, comme les Services, les dates, les heures, le lieu, le Tarif de l’aide familiale, les frais, les taxes et le montant total autorisé.",
        "8.2 Les Utilisateurs doivent vérifier les détails de la Réservation et corriger les erreurs avant de la confirmer. Toute modification importante de la portée, de la durée, du lieu ou du prix doit être consignée par la Plateforme et peut modifier le montant facturé.",
        "8.3 Sauf entente contraire, les prolongations sont facturées au Tarif de l’aide familiale, plus les frais applicables. Le Client autorise les frais supplémentaires pour une prolongation qu’il demande, approuve ou reçoit en connaissance de cause, sous réserve de la loi applicable.",
        "8.4 Les Utilisateurs ne peuvent pas utiliser la Plateforme pour organiser des Services interdits ou contourner des exigences légales. Poppynz peut refuser ou annuler une Réservation qui semble dangereuse, illégale, frauduleuse, hors de la portée de la Plateforme ou contraire aux présentes Conditions.",
        "8.5 Les Services récurrents sont organisés au moyen d’une Entente de service que le Client et l’Aide familiale négocient et signent par la Plateforme. L’Entente de service consigne les Services, les tarifs, l’horaire hebdomadaire, les frais et le préavis, et fait partie de l’arrangement entre eux. Une fois signée, elle ne peut pas être modifiée : pour en changer les conditions, les parties y mettent fin et en signent une nouvelle.",
        "8.6 Les séances supplémentaires hors de l’horaire récurrent n’ont lieu que si le Client et l’Aide familiale les confirment tous deux par la Plateforme. Le silence ne vaut jamais confirmation. Le Client qui propose ou confirme une séance supplémentaire autorise Poppynz à débiter le mode de paiement enregistré du montant affiché à ce moment.",
      ],
    },
    {
      n: "9",
      title: "Paiements, frais et versements",
      items: [
        "9.1 Tous les prix sont en dollars canadiens, sauf indication claire contraire sur la Plateforme.",
        "9.2 Les Frais de l’aide familiale sont calculés à partir du Tarif de l’aide familiale et des détails confirmés de la Réservation.",
        "9.3 Frais de service de l’aide familiale. Poppynz retient sur le versement de l’Aide familiale des frais de service correspondant à 15 % des Frais de l’aide familiale. Sous réserve des remboursements, rétrofacturations, corrections, retenues légales et autres rajustements prévus aux présentes Conditions, l’Aide familiale reçoit 85 % des Frais de l’aide familiale.",
        "9.4 Frais de service de la Famille. Poppynz facture au Client des frais de service correspondant à 5 % des Frais de l’aide familiale. Ces frais s’ajoutent aux Frais de l’aide familiale et ne les réduisent pas. Exemple : pour 100,00 $ de Frais de l’aide familiale, le Client paie 105,00 $ plus taxes, Poppynz reçoit 20,00 $ (15,00 $ retenus sur les Frais de l’aide familiale et 5,00 $ de frais de service de la Famille) et l’Aide familiale reçoit 85,00 $.",
        "9.5 Avant que le Client confirme une Réservation ou signe une Entente de service, la Plateforme affiche les Frais de l’aide familiale, les frais de service de la Famille, les taxes applicables, les autres frais et le total à autoriser ou à débiter.",
        "9.6 Les taxes applicables sont calculées et affichées lorsque la loi l’exige. Le traitement fiscal des Frais de l’aide familiale, des frais et des versements peut différer.",
        "9.7 Les paiements sont traités par des fournisseurs de paiement tiers. En ajoutant un mode de paiement ou en confirmant une transaction, le Client autorise Poppynz et ses fournisseurs de paiement à vérifier le mode de paiement et à autoriser, percevoir, retenir, régler, rembourser ou autrement traiter les montants affichés, comme le prévoient les présentes Conditions.",
        "9.8 Un paiement peut être autorisé ou perçu à la confirmation d’une Réservation. Pour une Entente de service, Poppynz place une retenue sur la carte du Client avant chaque cycle de facturation pour les séances prévues de ce cycle et la perçoit le premier jour du cycle, avant le début des soins. Si une retenue est refusée, Poppynz réessaie ; si le paiement n’a pas réussi au début du cycle, les séances de ce cycle sont suspendues jusqu’à ce qu’il réussisse.",
        "9.9 Les versements sont normalement effectués après l’exécution des Services, sous réserve des étapes de confirmation, des différends, des annulations, des remboursements, des rétrofacturations, des examens de fraude ou de conformité, des réserves et des délais de traitement du fournisseur de paiement.",
        "9.10 Poppynz peut corriger les erreurs de paiement et rajuster les montants en raison de remboursements convenus, d’annulations, de rétrofacturations, de transactions en double, de prolongations, de soupçons de fraude, d’exigences légales ou de manquements aux présentes Conditions, et expliquera les rajustements importants lorsque c’est raisonnablement possible. Les frais en vigueur sont affichés avant chaque transaction ; une modification des frais ne s’applique pas à une Réservation ou à une Entente de service déjà confirmée.",
        "9.11 Les Utilisateurs ne doivent pas payer ni accepter de paiement hors de la Plateforme pour des Services organisés par la Plateforme.",
      ],
    },
    {
      n: "10",
      title: "Annulations, absences et remboursements",
      items: [
        "10.1 Annulation par le Client au moins 24 heures avant le début prévu : le Client reçoit le remboursement complet des Frais de l’aide familiale et des frais de service de la Famille pour la séance annulée, taxes rajustées.",
        "10.2 Annulation par le Client moins de 24 heures avant le début prévu : le Client reçoit le remboursement de 75 % des Frais de l’aide familiale et de la totalité des frais de service de la Famille correspondants, taxes rajustées. Les 25 % restants des Frais de l’aide familiale constituent des frais d’annulation tardive versés à l’Aide familiale à titre d’indemnité.",
        "10.3 Annulation ou absence de l’Aide familiale : le Client reçoit le remboursement complet des Frais de l’aide familiale et des frais de service de la Famille, taxes rajustées. Poppynz peut aider le Client à trouver une autre Aide familiale, sans garantir de remplacement.",
        "10.4 Absence du Client ou impossibilité de donner accès à l’heure prévue : la séance n’est généralement pas remboursable, mais Poppynz peut examiner des circonstances exceptionnelles.",
        "10.5 Les Services incomplets, gravement déficients ou contestés sont examinés selon la section 11. Un remboursement n’est pas automatique du seul fait qu’un Utilisateur est insatisfait, mais rien dans les présentes Conditions ne limite un remboursement ou un recours exigé par la loi.",
        "10.6 Le délai de remboursement dépend du fournisseur de paiement et de l’institution financière de l’Utilisateur, que Poppynz ne contrôle pas.",
      ],
    },
    {
      n: "11",
      title: "Plaintes et contestations de paiement",
      items: [
        "11.1 Signalez toute préoccupation concernant un service ou un paiement par la Plateforme ou à support@poppynz.com dès que raisonnablement possible et, si possible, dans les 24 heures suivant la fin prévue de la séance. Un avis tardif peut compliquer l’enquête, mais ne retire aucun droit auquel on ne peut légalement renoncer.",
        "11.2 Poppynz peut demander des renseignements, suspendre temporairement un versement, communiquer avec les Utilisateurs concernés et prendre des mesures provisoires ou définitives raisonnables, notamment corriger des frais, libérer ou annuler un paiement, accorder un remboursement complet ou partiel, restreindre un compte ou refuser d’autres transactions.",
        "11.3 Les Utilisateurs doivent participer de bonne foi et fournir les documents pertinents dont ils disposent raisonnablement. La décision interne de Poppynz ne limite aucun droit ni recours auquel la loi interdit de renoncer.",
        "11.4 Les Utilisateurs ne doivent pas soumettre sciemment une fausse contestation ni amorcer indûment une rétrofacturation. Poppynz peut recouvrer les coûts de rétrofacturation causés par une fraude ou un manquement important, dans la mesure permise par la loi.",
      ],
    },
    {
      n: "12",
      title: "Vérifications d’antécédents, titres et badges",
      items: [
        "12.1 L’Utilisateur autorise Poppynz et ses fournisseurs à vérifier son identité, ses titres, ses références, ses antécédents judiciaires ou en vue d’un travail auprès de personnes vulnérables et d’autres renseignements d’admissibilité, lorsqu’il y consent séparément et que la loi le permet.",
        "12.2 Un badge ou une mention comme « vérifiée », « antécédents vérifiés », « contrôlée » ou « certifiée » signifie seulement que le processus indiqué de la Plateforme a été mené à partir des renseignements disponibles à ce moment. Ce n’est pas une garantie d’identité, de moralité, de compétence, de conduite future, de sécurité, d’aptitude ou d’absence de dossier.",
        "12.3 Les vérifications peuvent être incomplètes, retardées, limitées par territoire ou incapables de révéler des événements ultérieurs. Les Clients doivent prendre leurs propres décisions d’aptitude. Les Utilisateurs doivent nous aviser sans délai si un titre expire, est suspendu ou devient inexact.",
        "12.4 Poppynz peut retirer un badge, demander des documents à jour ou restreindre l’accès lorsqu’une vérification est incomplète, expirée, contestée ou ne répond plus aux exigences de la Plateforme.",
        "12.5 Les frais d’une vérification, le cas échéant, sont affichés avant la commande. Une fois la vérification commandée auprès du fournisseur, ses frais ne sont pas remboursables, sauf si la loi l’exige.",
      ],
    },
    {
      n: "13",
      title: "Sécurité et conduite interdite",
      lead: "Les Utilisateurs ne doivent pas :",
      items: [
        "se livrer à de la violence, de la maltraitance, de la négligence, de l’exploitation, du harcèlement, de la discrimination, des représailles, de la traque, des menaces ou de l’inconduite sexuelle ;",
        "demander ou effectuer un travail illégal, dangereux, trompeur, sans permis ou non divulgué ;",
        "posséder ou consommer des drogues illégales pendant la prestation ou la réception de Services, ou avoir les facultés affaiblies au point de compromettre la sécurité ;",
        "amener une personne, un enfant ou un animal non autorisé à une Réservation ;",
        "photographier, enregistrer, publier ou divulguer des renseignements privés sur un ménage sans autorisation légale et consentement approprié ;",
        "se soustraire à ses obligations de paiement, manipuler les évaluations, soumettre de faux titres ou utiliser à mauvais escient les renseignements personnels d’un autre Utilisateur ;",
        "utiliser la Plateforme pour recruter à des fins étrangères, vendre des biens interdits ou faciliter la traite ou l’exploitation de personnes ;",
        "utiliser des moyens automatisés pour extraire, copier, surcharger, sonder ou perturber la Plateforme.",
      ],
      tail: "Si une personne semble en danger immédiat, communiquez d’abord avec les services d’urgence. Les préoccupations de sécurité peuvent aussi être signalées à support@poppynz.com.",
    },
    {
      n: "14",
      title: "Vie privée et confidentialité",
      items: [
        "14.1 Poppynz traite les renseignements personnels comme le décrit sa politique de confidentialité et conformément aux lois applicables.",
        "14.2 Les Utilisateurs peuvent recevoir des renseignements sensibles sur des enfants, des adultes à charge, des domiciles, des horaires, la santé, des codes d’accès et la situation familiale. Ils doivent les utiliser uniquement pour la Réservation, les protéger contre tout accès non autorisé et ne pas les conserver ni les divulguer sans consentement, sauf si la loi l’exige.",
        "14.3 Les Utilisateurs ne doivent pas publier de renseignements médicaux, financiers, d’identité ou autrement très sensibles non nécessaires dans les champs publics d’un profil ou dans les messages.",
      ],
    },
    {
      n: "15",
      title: "Évaluations et contenu des utilisateurs",
      items: [
        "15.1 Les Utilisateurs conservent la propriété des textes, photos, évaluations, renseignements de profil et autres contenus qu’ils soumettent (le « Contenu de l’utilisateur »).",
        "15.2 Vous accordez à Poppynz une licence mondiale, non exclusive et libre de redevances pour héberger, stocker, reproduire, mettre en forme, afficher et diffuser votre Contenu de l’utilisateur dans la mesure raisonnablement nécessaire pour exploiter, sécuriser, améliorer et promouvoir la Plateforme, sous réserve de la politique de confidentialité et de la loi.",
        "15.3 Vous confirmez détenir les droits et consentements nécessaires pour soumettre votre Contenu de l’utilisateur et qu’il est exact, légal et ne porte atteinte aux droits de personne. Ne téléversez pas d’images ou de renseignements sur un enfant ou une autre personne sans l’autorisation appropriée.",
        "15.4 Les évaluations doivent refléter des expériences réelles et ne doivent contenir ni menaces, ni propos discriminatoires, ni renseignements privés, ni fausses allégations, ni contenu illégal. Poppynz peut modérer ou retirer du contenu, sans être tenue de tout examiner au préalable.",
      ],
    },
    {
      n: "16",
      title: "Propriété intellectuelle",
      items: [
        "16.1 La Plateforme, y compris ses logiciels, sa conception, son image de marque, ses textes, ses éléments graphiques, ses bases de données et les marques Poppynz, appartient à Full St3am Ahead Inc. ou lui est concédée sous licence, et est protégée par les lois sur la propriété intellectuelle.",
        "16.2 Sous réserve des présentes Conditions, Poppynz vous accorde une licence limitée, révocable, non exclusive et incessible d’utiliser la Plateforme aux fins personnelles ou internes prévues.",
        "16.3 Vous ne pouvez pas copier, vendre, sous-licencier, faire de l’ingénierie inverse, créer des œuvres dérivées, retirer les mentions de propriété ni exploiter commercialement la Plateforme, sauf si la loi le permet ou avec notre autorisation écrite.",
      ],
    },
    {
      n: "17",
      title: "Services et liens de tiers",
      items: [
        "17.1 La Plateforme repose sur des fournisseurs de paiement, de vérification d’identité et d’antécédents, de cartographie, des outils de communication et des sites de tiers, ou renvoie à ceux-ci. Leurs propres conditions et pratiques de confidentialité peuvent s’appliquer.",
        "17.2 Poppynz ne contrôle pas et n’est pas responsable du contenu, de la disponibilité, de la sécurité ou des actes de tiers, sauf dans la mesure où cette responsabilité ne peut légalement être exclue.",
      ],
    },
    {
      n: "18",
      title: "Assurance et risques",
      items: [
        "18.1 Les Aides familiales, les Clients et les Garderies sont responsables de déterminer et d’obtenir l’assurance adaptée à leurs activités, comme une assurance responsabilité, automobile, habitation, locataire, entreprise, professionnelle, santé et sécurité au travail ou liée à l’emploi.",
        "18.2 Sauf mention écrite expresse sur la Plateforme, Poppynz n’offre aucune assurance pour un Utilisateur, une Réservation, un véhicule, un domicile, une blessure, une perte de biens ou une réclamation de tiers.",
        "18.3 Les Utilisateurs devraient vérifier que leurs activités prévues sont couvertes par leurs assurances. La disponibilité de la Plateforme ou d’une Réservation ne confirme aucune couverture.",
      ],
    },
    {
      n: "19",
      title: "Suspension et résiliation",
      items: [
        "19.1 Vous pouvez cesser d’utiliser la Plateforme et demander la fermeture de votre compte en tout temps, sous réserve des Réservations, Ententes de service, paiements et différends en cours, des obligations légales de conservation et de la politique de confidentialité.",
        "19.2 Poppynz peut enquêter, restreindre, suspendre ou résilier l’accès, retirer du contenu, annuler une Réservation, retenir ou retarder un versement dans la mesure permise par la loi, ou prendre d’autres mesures de protection raisonnables si elle croit qu’il y a fraude, risque pour la sécurité, conduite illégale, non-paiement, manquement important, échec de vérification ou risque pour la Plateforme ou une autre personne.",
        "19.3 Lorsque c’est approprié et légal, Poppynz donnera avis d’une restriction importante et la possibilité de joindre le soutien. Des mesures immédiates peuvent être prises lorsque c’est raisonnablement nécessaire pour la sécurité, la prévention de la fraude, la conformité légale ou la protection d’autrui.",
        "19.4 Les dispositions qui, de par leur nature, doivent survivre à la résiliation, notamment les obligations de paiement, la propriété intellectuelle, la confidentialité, les exonérations, les limites de responsabilité, les indemnités, les dispositions sur les différends et les dossiers, survivent.",
      ],
    },
    {
      n: "20",
      title: "Disponibilité et modifications de la Plateforme",
      items: [
        "20.1 Poppynz peut ajouter, modifier, suspendre ou abandonner des fonctions. Nous ne garantissons pas un accès ininterrompu, sans erreur ou disponible partout.",
        "20.2 Poppynz peut corriger des erreurs, effectuer de la maintenance, fixer des limites d’utilisation raisonnables ou bloquer l’accès lorsque la sécurité ou la conformité légale l’exige.",
      ],
    },
    {
      n: "21",
      title: "Exonérations",
      items: [
        "21.1 Dans toute la mesure permise par la loi, la Plateforme est fournie « telle quelle » et « selon sa disponibilité », sans déclaration, garantie ou condition d’aucune sorte, expresse, implicite, légale ou accessoire, notamment quant à la qualité marchande, à l’adaptation à un usage particulier, au titre, à l’absence de contrefaçon, à la disponibilité ou à l’exactitude.",
        "21.2 Poppynz ne garantit pas qu’un Utilisateur convient, que des Services seront disponibles ou satisfaisants, qu’une Réservation sera menée à terme, qu’une place en garderie se libérera, ni que les renseignements d’un Utilisateur ou d’un tiers sont complets ou à jour.",
        "21.3 Rien dans les présentes Conditions n’exclut une déclaration, garantie, condition, un droit ou un recours qui ne peut légalement être exclu ou faire l’objet d’une renonciation.",
      ],
    },
    {
      n: "22",
      title: "Limitation de responsabilité",
      items: [
        "22.1 Rien dans les présentes Conditions ne limite une responsabilité qui ne peut légalement l’être, notamment la responsabilité découlant de la fraude, de la faute lourde ou de l’inconduite délibérée de Poppynz, ou d’un décès ou d’une blessure causés par sa négligence, lorsque la loi interdit de la limiter.",
        "22.2 Dans toute la mesure permise par la loi, Poppynz et ses administrateurs, dirigeants, employés, entrepreneurs, sociétés affiliées et mandataires ne sont pas responsables des dommages indirects, accessoires, spéciaux, exemplaires, punitifs ou consécutifs, ni de la perte de profits, de revenus, de données, d’occasions, d’achalandage ou d’économies prévues, découlant de la Plateforme, d’une Réservation, des Services, d’un autre Utilisateur ou de services de tiers.",
        "22.3 Dans toute la mesure permise par la loi, la responsabilité totale de Poppynz découlant des présentes Conditions, de la Plateforme ou d’une transaction ne dépassera pas le plus élevé des montants suivants : a) les frais de service de Poppynz payés par vous ou retenus sur vos versements au cours des six mois précédant l’événement à l’origine de la réclamation ; b) 100 $ CA.",
        "22.4 Ces limites s’appliquent quel que soit le fondement juridique et même si un recours n’atteint pas son but essentiel, mais seulement dans la mesure où la loi applicable le permet.",
      ],
    },
    {
      n: "23",
      title: "Indemnisation",
      items: [
        "23.1 Dans la mesure permise par la loi, vous défendrez et indemniserez Poppynz et ses administrateurs, dirigeants, employés, entrepreneurs, sociétés affiliées et mandataires, et les tiendrez à couvert, à l’égard des réclamations de tiers, pertes, responsabilités, dommages, jugements, pénalités et frais juridiques raisonnables découlant de vos Services ou de la réception de Services, de votre manquement aux présentes Conditions, de votre négligence, inconduite ou violation de la loi, de votre Contenu de l’utilisateur ou de votre atteinte aux droits d’autrui.",
        "23.2 Cette indemnisation ne s’applique pas dans la mesure où la réclamation a été causée par la négligence, la fraude, l’inconduite délibérée ou le manquement à la loi de la personne qui demande l’indemnisation, et ne restreint aucun droit auquel on ne peut légalement renoncer.",
        "23.3 Poppynz peut diriger, de façon raisonnable, la défense et le règlement d’une réclamation visée. Vous devez collaborer. Poppynz n’acceptera pas, sans votre consentement, qui ne peut être refusé sans motif raisonnable, un règlement qui reconnaît une faute personnelle de votre part ou vous impose une obligation non pécuniaire.",
      ],
    },
    {
      n: "24",
      title: "Droit applicable et différends",
      items: [
        "24.1 Les présentes Conditions sont régies par les lois de la province de l’Ontario et les lois fédérales du Canada qui s’y appliquent, sans égard aux règles de conflit de lois.",
        "24.2 Avant d’intenter une procédure judiciaire, envoyez à support@poppynz.com une description écrite du différend et du règlement souhaité, et accordez à Poppynz 30 jours pour répondre. Cette démarche ne suspend pas les délais de prescription et n’empêche pas de demander une mesure urgente.",
        "24.3 Sous réserve des lois sur la protection du consommateur et des droits auxquels on ne peut renoncer, les tribunaux de l’Ontario sont compétents à l’égard des différends relatifs aux présentes Conditions ou à la Plateforme, y compris la Cour des petites créances lorsqu’elle est compétente.",
        "24.4 Rien dans les présentes Conditions n’empêche un Utilisateur de porter plainte auprès d’un organisme de réglementation, des forces de l’ordre, d’une autorité de protection de la vie privée, d’une autorité en matière de normes du travail, d’une autorité de protection du consommateur ou de tout autre organisme compétent.",
        "24.5 La Plateforme est offerte aux personnes qui se trouvent au Canada. Si vous l’utilisez depuis l’étranger, y compris depuis les États-Unis, vous le faites de votre propre initiative et êtes responsable du respect des lois locales, et les présentes Conditions demeurent régies par les lois de l’Ontario. Dans la mesure permise par la loi applicable, les différends doivent être soumis individuellement et non à titre de demandeur ou de membre d’un recours collectif ou d’une action représentative.",
        "24.6 Si vous êtes un consommateur au Québec ou dans une autre province dont la loi sur la protection du consommateur vous accorde des droits auxquels on ne peut renoncer, notamment le droit d’intenter une action dans votre province, rien dans les présentes Conditions ne limite ces droits.",
      ],
    },
    {
      n: "25",
      title: "Modifications des présentes Conditions",
      items: [
        "25.1 Poppynz peut mettre à jour les présentes Conditions. Nous publierons les Conditions révisées et mettrons à jour la date en haut de la page.",
        "25.2 Pour une modification importante, Poppynz donnera un préavis raisonnable par la Plateforme, par courriel ou par un autre moyen approprié avant son entrée en vigueur, sauf si une modification plus rapide est raisonnablement exigée par la loi, la sécurité, la prévention de la fraude ou un besoin opérationnel urgent.",
        "25.3 Lorsque la loi l’exige, Poppynz vous demandera d’accepter la modification. L’utilisation continue après la date d’entrée en vigueur vaut acceptation seulement dans la mesure permise par la loi. Les modifications ne changent pas une Réservation confirmée ni une Entente de service signée, sauf si la loi l’exige ou si les Utilisateurs concernés y consentent.",
      ],
    },
    {
      n: "26",
      title: "Communications et signatures électroniques",
      items: [
        "26.1 Vous acceptez de recevoir par voie électronique les communications transactionnelles, comme les avis de compte, confirmations de Réservation, reçus, avis de politique et messages de sécurité. Ce ne sont pas des messages promotionnels.",
        "26.2 Les messages promotionnels ne sont envoyés qu’avec consentement, conformément à la Loi canadienne anti-pourriel. Vous pouvez vous désabonner en tout temps sans que cela touche les messages transactionnels.",
        "26.3 L’acceptation, les documents, les avis et les signatures électroniques, notamment le fait de cocher une case et de confirmer sur la Plateforme, sont contraignants dans la mesure permise par la loi. Tenez à jour votre adresse courriel et vos coordonnées.",
      ],
    },
    {
      n: "27",
      title: "Dispositions générales",
      items: [
        "27.1 Les présentes Conditions, la politique de confidentialité, les confirmations de Réservation, toute Entente de service et toute condition supplémentaire expressément intégrée au moment de la transaction constituent l’entente intégrale entre vous et Poppynz concernant la Plateforme, sous réserve des droits auxquels on ne peut renoncer.",
        "27.2 Si une disposition est jugée invalide ou inapplicable, elle sera limitée dans la mesure minimale nécessaire et le reste des présentes Conditions demeurera en vigueur.",
        "27.3 Le fait que Poppynz n’exerce pas un droit ne constitue pas une renonciation. Une renonciation doit être écrite et ne vaut que pour le cas précis mentionné.",
        "27.4 Vous ne pouvez pas céder les présentes Conditions sans le consentement écrit de Poppynz. Poppynz peut les céder dans le cadre d’un financement, d’une réorganisation, d’une vente, d’une fusion ou d’un transfert de la Plateforme ou de l’entreprise, sous réserve de la loi applicable.",
        "27.5 Les titres ne servent qu’à faciliter la lecture. « Notamment » signifie « notamment, sans s’y limiter ». Le singulier comprend le pluriel lorsque le contexte s’y prête.",
        "27.6 Les présentes Conditions sont offertes en français et en anglais. Les deux versions font également foi.",
        "27.7 Les protections de Poppynz, notamment la vérification de l’identité et des antécédents, la protection des paiements et le soutien en cas de litige, ne s’appliquent qu’aux communications, contrats et paiements effectués par la Plateforme. Si vous choisissez de communiquer, de prendre des arrangements ou de payer en dehors de la Plateforme, vous le faites à vos propres risques, et Poppynz n’est pas responsable des pertes, litiges ou préjudices découlant de ces échanges.",
      ],
    },
    {
      n: "28",
      title: "Club des huit bras (programme de récompenses)",
      items: [
        "28.1 Participation. Tout Client et toute Aide familiale dont le compte est en règle est membre du Club des huit bras sans frais. Aucun achat ni paiement n’est nécessaire pour y adhérer. Vous pouvez cesser d’y participer en tout temps en communiquant avec le soutien.",
        "28.2 Gagner des Câlins. Vous gagnez des Câlins pour les activités, selon les montants et aux moments indiqués sur la page du Club des huit bras de la Plateforme au moment de l’activité. Ces règles font partie des présentes Conditions. Les Câlins ne sont crédités qu’une fois l’activité admissible terminée et tout délai d’attente indiqué écoulé. Par exemple, les Câlins pour des soins payés sont crédités après la période de règlement indiquée, afin qu’une annulation, un remboursement ou un litige puisse d’abord être pris en compte.",
        "28.3 Recommandations et invitations. Lorsque vous invitez une personne sur Poppynz, vous confirmez que vous la connaissez et qu’elle s’attendrait raisonnablement à recevoir de vos nouvelles, et vous consentez à ce que Poppynz lui envoie l’invitation en votre nom, en vous désignant comme expéditeur. Les Câlins liés à une invitation ne sont gagnés que si la personne invitée est une personne réelle, ouvre son propre compte, le vérifie et remplit toute autre condition indiquée. Chaque personne ne compte qu’une fois, et seulement pour le premier Utilisateur qui l’a invitée, et le nombre d’invitations pouvant rapporter des Câlins est limité. S’inviter soi-même, créer ou faire créer des comptes pour des personnes qui n’ont pas l’intention d’utiliser la Plateforme ou tout arrangement semblable ne rapporte aucun Câlin.",
        "28.4 Utiliser vos Câlins. Vous pouvez échanger vos Câlins contre les récompenses offertes à votre type de compte sur la page du Club des huit bras, tant qu’elles sont offertes. Poppynz applique chaque récompense après votre demande, par exemple sous forme de rabais sur une Réservation future ou de crédit sur une vérification d’antécédents. Une récompense ne réduit pas le montant versé à une Aide familiale pour une Réservation : Poppynz en assume le coût. Les récompenses ne peuvent être échangées contre de l’argent ou un crédit que si la loi l’exige, et ne peuvent être cumulées, transférées ou revendues que dans la mesure indiquée sur la page du Club des huit bras. Si Poppynz ne peut pas appliquer une récompense demandée, les Câlins sont remis à votre solde.",
        "28.5 Aucune valeur en argent; incessibilité. Les Câlins n’ont aucune valeur en argent. Ils ne peuvent être achetés, vendus, transférés, mis en commun, transmis par succession ou cédés, et ne portent pas intérêt. Poppynz ne verse pas d’argent en échange de Câlins, y compris à la fermeture d’un compte, sauf si la loi l’exige.",
        "28.6 Expiration. Les Câlins n’expirent pas avec le passage du temps. Ils prennent fin uniquement dans les cas prévus aux articles 28.7, 28.8 et 28.9.",
        "28.7 Corrections et usage abusif. Poppynz peut retirer des Câlins, ou refuser ou annuler une récompense, lorsque des Câlins ont été crédités par erreur ou pour une activité par la suite annulée, remboursée, contestée auprès de la banque ou jugée contraire aux présentes Conditions, ainsi que lorsque Poppynz a des motifs raisonnables de croire qu’ils ont été obtenus par fraude, au moyen de comptes faux ou en double, d’une auto-recommandation ou d’un autre usage abusif. Poppynz peut suspendre la participation au Club des huit bras pendant son enquête, conformément à l’article 19. Lorsque c’est approprié et permis par la loi, Poppynz vous informe d’une correction et vous pouvez communiquer avec le soutien à ce sujet.",
        "28.8 Fermeture du compte. Si vous fermez votre compte, ou si Poppynz y met fin en vertu de l’article 19.2, vos Câlins et vos demandes de récompense en attente prennent fin à la fermeture. Avant de fermer votre compte, vous pouvez utiliser les Câlins que vous détenez, sous réserve de l’article 28.7.",
        "28.9 Modifications du programme. Poppynz peut modifier la façon de gagner des Câlins, les récompenses offertes et le nombre de Câlins requis pour une récompense, ou mettre fin au Club des huit bras. Poppynz donne un préavis d’au moins 30 jours par la Plateforme ou par courriel avant qu’une modification réduisant la valeur des Câlins que vous détenez prenne effet, ou avant de mettre fin au programme. Pendant ce préavis, vous pouvez utiliser vos Câlins selon les règles existantes. Les modifications qui ne font qu’ajouter de nouvelles façons de gagner des Câlins ou de nouvelles récompenses peuvent prendre effet immédiatement.",
        "28.10 Taxes et impôts. Vous êtes responsable de tout impôt ou de toute taxe pouvant s’appliquer aux récompenses que vous recevez. Les Aides familiales agissent à titre d’entrepreneurs indépendants (article 3), et une récompense liée à leur travail sur la Plateforme peut constituer un revenu imposable.",
        "28.11 Ordre de priorité. En cas de conflit entre la page du Club des huit bras et le présent article, le présent article l’emporte, sauf en ce qui concerne les montants et les conditions pour gagner et utiliser des Câlins, qui sont ceux indiqués sur la page du Club des huit bras.",
      ],
    },
    {
      n: "29",
      title: "Nous joindre",
      lead: `Full St3am Ahead Inc., faisant affaire sous le nom Poppynz, ${ADDRESS}. Courriel : support@poppynz.com. Vous pouvez nous demander en tout temps une copie téléchargeable des présentes Conditions.`,
    },
  ],
};

export const agreementFr: LegalDoc = {
  title: "Entente de service",
  intro:
    "L’entente type qu’une famille et une aide familiale signent dans l’application Poppynz avant le début des soins récurrents. Les services, tarifs, horaires, frais et dates y sont remplis à partir de ce qu’elles conviennent dans l’application.",
  note: `Dernière mise à jour : ${UPDATED}`,
  sections: [
    {
      n: "1",
      title: "Parties",
      items: [
        "1.1 L’entente est conclue par l’intermédiaire de la plateforme Poppynz (la « Plateforme ») entre la Famille et l’Aide familiale qui y sont nommées, chacune étant une « Partie » et ensemble les « Parties ».",
        "1.2 Full St3am Ahead Inc., faisant affaire sous le nom Poppynz (« Poppynz »), exploite la Plateforme et n’est pas partie à l’entente.",
      ],
    },
    {
      n: "2",
      title: "Services",
      items: [
        "2.1 L’Aide familiale s’engage à fournir les services énumérés dans l’entente (les « Services »), aux tarifs horaires et selon les heures hebdomadaires indiqués, avec les attentes convenues.",
        "2.2 L’Aide familiale exécutera les Services avec soin et compétence, de façon sécuritaire et professionnelle, conformément aux attentes convenues et aux lignes directrices de la communauté Poppynz.",
        "2.3 L’Aide familiale exécutera les Services personnellement et ne peut se faire remplacer ni en sous-traiter une partie sans l’accord préalable de la Famille par la Plateforme.",
        "2.4 Les services qui ne figurent pas dans l’entente n’y sont pas visés.",
      ],
    },
    {
      n: "3",
      title: "Horaire et durée",
      items: [
        "3.1 Les séances se répètent chaque semaine, les jours et aux heures indiqués dans l’entente, selon le fuseau horaire mentionné.",
        "3.2 L’entente commence à la date de début indiquée. Elle prend fin à sa date de fin, s’il y en a une, sinon elle se poursuit jusqu’à ce qu’on y mette fin selon la section 8.",
      ],
    },
    {
      n: "4",
      title: "Frais et paiement",
      items: [
        "4.1 L’entente indique, pour chaque semaine de l’horaire, le montant des services de soins, les frais de service Poppynz de la Famille, le total payé par la Famille, la commission de Poppynz retenue sur les gains de l’Aide familiale, le montant net de l’Aide familiale et les taxes applicables.",
        "4.2 Cycles de facturation. Poppynz place une préautorisation sur le mode de paiement de la Famille avant chaque cycle de facturation pour les séances prévues de ce cycle, et perçoit le paiement le premier jour du cycle, avant toute séance.",
        "4.3 Paiement refusé. Si une préautorisation est refusée, Poppynz réessaie. Si le paiement n’a pas réussi au début du cycle, les séances de ce cycle sont suspendues jusqu’à ce qu’il réussisse, et l’Aide familiale n’est pas tenue d’offrir les séances suspendues.",
        "4.4 Paiement de l’Aide familiale. Poppynz verse les gains nets de l’Aide familiale par la Plateforme après la fin de chaque cycle.",
        "4.5 Paiements par la Plateforme seulement. Les Parties s’engagent à ne pas offrir, faire ou accepter de paiement hors de la Plateforme pour les Services, ou pour d’autres services de soins convenus entre elles, pendant que l’entente est en vigueur.",
        "4.6 Impôts et cotisations obligatoires. L’Aide familiale est responsable de déclarer ses revenus et de payer son impôt, ainsi que les cotisations au Régime de pensions du Canada applicables au travail autonome. Aucun montant payé en vertu de l’entente ne comprend de cotisations au Régime de pensions du Canada, de cotisations d’assurance-emploi ni d’indemnités de vacances, et ni la Famille ni Poppynz ne les retiendront ni ne les verseront.",
      ],
    },
    {
      n: "5",
      title: "Séances supplémentaires",
      items: [
        "5.1 Chaque Partie peut proposer, par la Plateforme, une séance supplémentaire hors de l’horaire hebdomadaire : une date, une heure de début et de fin, et l’un des Services convenus au tarif convenu. Une séance supplémentaire peut être datée d’un nombre limité de jours dans le passé, pour consigner une séance qui a déjà eu lieu.",
        "5.2 Une séance supplémentaire n’est convenue que lorsque les deux Parties la confirment par la Plateforme. Le silence ne vaut jamais confirmation. Une proposition non confirmée dans le délai affiché devient caduque, et rien n’est facturé.",
        "5.3 La Famille autorise Poppynz à débiter son mode de paiement enregistré pour chaque séance supplémentaire qu’elle propose ou confirme, aux tarifs horaires convenus plus les frais de service Poppynz de la Famille et les taxes applicables, du montant qui lui est affiché au moment où elle donne cette autorisation.",
        "5.4 Le débit est effectué peu après la confirmation par les deux Parties et, d’ici là, chaque Partie peut annuler sans frais. Il est ajouté au paiement du cycle en cours si celui-ci n’a pas encore été perçu, sinon il est débité séparément.",
        "5.5 Si le débit est refusé, Poppynz réessaie. Un débit refusé pour une séance supplémentaire n’a aucune incidence sur l’horaire hebdomadaire.",
        "5.6 L’Aide familiale est payée pour une séance supplémentaire une fois le débit réussi. Une fois débitée, la séance supplémentaire est traitée comme toute autre séance, y compris selon la section 6.",
      ],
    },
    {
      n: "6",
      title: "Annulations et remboursements",
      lead: "Les séances annulées, les absences et les remboursements sont régis par la section 10 des Conditions d’utilisation et politique de paiement de Poppynz, dans la version acceptée par les deux Parties, qui fait partie de l’entente.",
    },
    {
      n: "7",
      title: "Conduite, sécurité et vie privée",
      items: [
        "7.1 Chaque Partie confirme que les renseignements fournis sur la Plateforme, y compris les pièces d’identité et les vérifications d’antécédents, sont véridiques, à jour et complets, et les mettra à jour sans délai s’ils changent.",
        "7.2 La Famille informera l’Aide familiale de tout ce qui est utile pour offrir les Services en toute sécurité, notamment les allergies, les problèmes de santé, les médicaments, les personnes à joindre en cas d’urgence et les dangers dans le domicile. En cas d’urgence, l’Aide familiale communiquera d’abord avec les services d’urgence, puis avec la Famille.",
        "7.3 Rien dans l’entente ne limite une obligation légale de l’une ou l’autre Partie, notamment l’obligation de signaler un enfant ou une personne vulnérable ayant besoin de protection.",
        "7.4 Chaque Partie gardera confidentiels les renseignements personnels qu’elle apprend sur l’autre Partie et son ménage, et les utilisera uniquement pour exécuter l’entente, sauf si la loi exige leur communication. L’Aide familiale ne photographiera ni n’enregistrera aucune personne du ménage de la Famille, et ne publiera rien à son sujet, sans le consentement écrit de la Famille.",
      ],
    },
    {
      n: "8",
      title: "Fin de l’entente",
      items: [
        "8.1 Chaque Partie peut mettre fin à l’entente en tout temps par la Plateforme en donnant le préavis qui y est indiqué. Les séances prévues se poursuivent, et sont payables, jusqu’à la fin du préavis.",
        "8.2 Chaque Partie peut mettre fin à l’entente immédiatement, sans préavis, si l’autre Partie y manque gravement ou de façon répétée, si la conduite de l’autre Partie met en danger la santé ou la sécurité d’une personne, ou si Poppynz suspend ou ferme le compte de l’autre Partie.",
        "8.3 Une fois signée, l’entente ne peut pas être modifiée. Pour en changer les conditions, les Parties y mettent fin et en signent une nouvelle par la Plateforme. Convenir d’une séance supplémentaire ne modifie pas l’entente.",
        "8.4 Les obligations de paiement déjà exigibles, ainsi que les sections 6, 7.4, 9, 10 et 11, continuent de s’appliquer après la fin de l’entente.",
      ],
    },
    {
      n: "9",
      title: "Relation et responsabilité",
      items: [
        "9.1 L’Aide familiale fournit les Services à titre d’entrepreneure indépendante, et non d’employée de la Famille ou de Poppynz, et elle est libre d’accepter ou de refuser du travail, de fixer ses disponibilités et d’offrir ses services à d’autres. L’entente ne crée aucune relation d’emploi, société, coentreprise ni mandat entre la Famille, l’Aide familiale et Poppynz.",
        "9.2 Chaque Partie est responsable de ses propres actes et omissions et, dans la mesure permise par la loi, indemnisera l’autre des pertes causées par sa propre négligence, son inconduite délibérée ou son manquement à l’entente.",
        "9.3 Chaque Partie est responsable de déterminer si elle doit souscrire une assurance adaptée à sa situation.",
        "9.4 L’Aide familiale peut poser sa candidature à un poste d’employée chez Poppynz selon la section 5.6 des Conditions d’utilisation et politique de paiement de Poppynz. La candidature ne modifie pas l’entente, qui continue de s’appliquer telle quelle à moins qu’on y mette fin selon la section 8.",
      ],
    },
    {
      n: "10",
      title: "Rôle de Poppynz",
      items: [
        "10.1 Poppynz fournit la Plateforme que les Parties ont utilisée pour se trouver, convenir des conditions et traiter les paiements. Elle n’est pas partie à l’entente, n’emploie, ne dirige ni ne supervise l’Aide familiale, et n’offre pas les Services.",
        "10.2 Les vérifications d’identité et d’antécédents de Poppynz ont une portée limitée et ne garantissent la conduite de personne. Chaque Partie demeure responsable de sa propre décision de conclure l’entente.",
        "10.3 Les Conditions d’utilisation et politique de paiement et la politique de confidentialité de Poppynz s’appliquent à l’utilisation de la Plateforme par les deux Parties. En cas de conflit avec l’entente sur une question entre la Famille et l’Aide familiale, l’entente l’emporte.",
      ],
    },
    {
      n: "11",
      title: "Dispositions générales",
      items: [
        "11.1 L’entente, avec les politiques auxquelles elle renvoie, constitue l’entente intégrale entre les Parties concernant les Services et remplace toute discussion ou tout arrangement antérieur.",
        "11.2 Si une partie de l’entente est jugée invalide ou inapplicable, le reste demeure en vigueur.",
        "11.3 Aucune Partie ne peut céder l’entente à une autre personne.",
        "11.4 Les avis prévus par l’entente doivent être donnés par la Plateforme.",
        "11.5 Les Parties tenteront d’abord de régler tout différend de bonne foi, notamment au moyen du processus de règlement des différends de Poppynz.",
        "11.6 L’entente est régie par les lois de la province ou du territoire où les Services sont fournis et par les lois fédérales du Canada qui s’y appliquent.",
      ],
    },
    {
      n: "12",
      title: "Signature électronique",
      lead: "Chaque Partie signe électroniquement sur la Plateforme en cochant « J’ai lu et j’accepte » et en confirmant : la Famille avec « Signer et envoyer », l’Aide familiale avec « Accepter et signer ». Les Parties conviennent que cette signature électronique les lie juridiquement et a le même effet qu’une signature manuscrite. Poppynz consigne qui a signé, à quel moment et le texte exact signé, et chaque Partie peut en télécharger une copie sur la Plateforme.",
    },
  ],
};

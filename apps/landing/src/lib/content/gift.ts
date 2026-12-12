import type { Localized } from "./types";

/**
 * "Gift Now, Pay When Booked" (Kay, 2026-12-11). These are pledges, not gift cards: nothing is
 * paid until a helper is available. Never promise a number of hours (helpers set their own rates),
 * and don't call it a gift card until Stripe has approved prepaid gifts.
 */
export type GiftContent = {
  hero: { eyebrow: string; title: string; lead: string; cta: string; trust: string };
  tab: string;
  homeButton: string;
  steps: { eyebrow: string; title: string; items: { icon: string; title: string; text: string }[] };
  form: {
    eyebrow: string; title: string;
    amountTitle: string;
    amounts: { dollars: number; name: string; text: string }[];
    custom: { name: string; text: string; label: string };
    styleTitle: string;
    occasionLabel: string;
    occasions: { value: string; label: string }[];
    designLabel: string;
    designs: { value: "sky" | "magenta" | "sunshine"; label: string }[];
    peopleTitle: string;
    recipientName: string; recipientEmail: string; giverName: string; giverEmail: string;
    message: string; optional: string;
    when: string; whenHint: string;
    agree: string;
    submit: string; sending: string;
    preview: { label: string; title: (name: string) => string; someone: string; towards: string; from: (name: string) => string; you: string; pledge: string };
    thanks: { title: string; text: string; again: string };
    errors: { invalid: string; failed: string; busy: string };
  };
  faq: { eyebrow: string; title: string; note: string; items: { q: string; a: string }[] };
};

export const GIFT: Localized<GiftContent> = {
  en: {
    hero: {
      eyebrow: "Gift a helper",
      title: "Give the Gift of Help",
      lead: "For the new parent, the tired friend or the mom who does it all. Pledge an amount towards help at home, and pay only once we’ve found them a helper.",
      cta: "Choose a gift",
      trust: "Nothing to pay today"
    },
    tab: "Gift a Helper",
    homeButton: "Give the Gift of Help",
    steps: {
      eyebrow: "How it works",
      title: "Gift Now, Pay When Booked",
      items: [
        { icon: "la-gift", title: "You send the gift", text: "Pick an amount and a design, and add a note. They get a certificate by email, today or on the day you choose." },
        { icon: "la-map-marker-alt", title: "They tell us what helps", text: "They share their postal code and the kind of help they’d love. That stays between them and our team." },
        { icon: "la-hand-holding-heart", title: "We look for a helper", text: "When a suitable helper is available, we’ll write to you about payment. Nothing goes ahead before then." }
      ]
    },
    form: {
      eyebrow: "Your gift",
      title: "Make Someone’s Week Lighter",
      amountTitle: "Choose an amount",
      amounts: [
        { dollars: 50, name: "A Little Breather", text: "A little extra support" },
        { dollars: 75, name: "An Extra Pair of Hands", text: "Help with the everyday" },
        { dollars: 100, name: "The Gift of Time", text: "A few hours back in their week" },
        { dollars: 200, name: "A Day Made Easier", text: "Give someone a well-deserved break" },
        { dollars: 500, name: "The Village", text: "Support when they need it most" }
      ],
      custom: { name: "Your own amount", text: "Make it personal", label: "Amount in dollars ($25 to $1,000)" },
      styleTitle: "Make it theirs",
      occasionLabel: "Occasion",
      occasions: [
        { value: "just_because", label: "Just because" },
        { value: "new_baby", label: "New baby" },
        { value: "baby_shower", label: "Baby shower" },
        { value: "birthday", label: "Birthday" },
        { value: "holidays", label: "Holidays" },
        { value: "mothers_day", label: "Mother’s Day" },
        { value: "thank_you", label: "Thank you" }
      ],
      designLabel: "Design",
      designs: [{ value: "magenta", label: "Magenta" }, { value: "sky", label: "Sky blue" }, { value: "sunshine", label: "Sunshine" }],
      peopleTitle: "Who’s it for?",
      recipientName: "Their first name",
      recipientEmail: "Their email",
      giverName: "Your name",
      giverEmail: "Your email",
      message: "Your message",
      optional: "optional",
      when: "Send it on",
      whenHint: "Leave empty to send it as soon as you confirm. Dated gifts arrive in the morning, Toronto time.",
      agree: "I plan to pay this amount once a helper is available, and I have their permission or know they’d welcome this email.",
      submit: "Send my gift",
      sending: "Sending…",
      preview: {
        label: "Certificate preview",
        title: (name) => `A gift of help for ${name}`,
        someone: "someone you love",
        towards: "towards help at home with Poppynz",
        from: (name) => `With love from ${name}`,
        you: "you",
        pledge: "This is a pledge, not a prepaid card. It’s paid once a suitable helper is available."
      },
      thanks: { title: "Almost there! Check your email.", text: "We’ve sent you a link to confirm your gift. Nothing goes to them until you press the button in that email.", again: "Send another gift" },
      errors: { invalid: "Please check the details and try again.", failed: "Your gift couldn’t be sent. Please try again.", busy: "Lots of gifts are being sent right now. Please try again in a couple of minutes." }
    },
    faq: {
      eyebrow: "Questions",
      title: "Good to Know",
      note: "Planning gifts for your team or a baby shower group? Email <a href=\"mailto:support@poppynz.com\">support@poppynz.com</a>.",
      items: [
        { q: "When do I pay?", a: "Not today. Once a suitable helper is available near them, we’ll write to you about payment, and the booking goes ahead only after that." },
        { q: "How many hours does my gift cover?", a: "It depends. Helpers set their own hourly rates, so a gift is an amount, not a number of hours. Booking fees and any tax come out of it too." },
        { q: "What if there’s no helper nearby?", a: "Then you don’t pay. Your gift also shows us where families need help, so we know where to look for helpers next." },
        { q: "Can I change my mind?", a: "Yes. It’s a promise, not a purchase. Write to us any time before you’ve paid." },
        { q: "Will they see my email address?", a: "No. They see your name, your message and the amount. You won’t see the answers they give us." }
      ]
    }
  },
  fr: {
    hero: {
      eyebrow: "Offrir de l’aide",
      title: "Offrez un coup de main",
      lead: "Pour un nouveau parent, une amie fatiguée ou la maman qui fait tout. Promettez un montant pour de l’aide à la maison et payez seulement lorsque nous avons trouvé une aide.",
      cta: "Choisir un cadeau",
      trust: "Rien à payer aujourd’hui"
    },
    tab: "Offrir de l’aide",
    homeButton: "Offrir un coup de main",
    steps: {
      eyebrow: "Comment ça marche",
      title: "Offrez maintenant, payez à la réservation",
      items: [
        { icon: "la-gift", title: "Vous envoyez le cadeau", text: "Choisissez un montant et un modèle, puis ajoutez un mot. La personne reçoit un certificat par courriel, aujourd’hui ou le jour de votre choix." },
        { icon: "la-map-marker-alt", title: "Elle nous dit ce qui l’aiderait", text: "Elle indique son code postal et le type d’aide souhaité. Cela reste entre elle et notre équipe." },
        { icon: "la-hand-holding-heart", title: "Nous cherchons une aide", text: "Lorsqu’une aide convenable est disponible, nous vous écrivons au sujet du paiement. Rien ne se fait avant." }
      ]
    },
    form: {
      eyebrow: "Votre cadeau",
      title: "Allégez la semaine d’un proche",
      amountTitle: "Choisissez un montant",
      amounts: [
        { dollars: 50, name: "Un petit répit", text: "Un petit soutien de plus" },
        { dollars: 75, name: "Deux mains de plus", text: "De l’aide au quotidien" },
        { dollars: 100, name: "Le cadeau du temps", text: "Quelques heures à soi dans la semaine" },
        { dollars: 200, name: "Une journée plus facile", text: "Offrez une pause bien méritée" },
        { dollars: 500, name: "Le village", text: "Du soutien quand ça compte le plus" }
      ],
      custom: { name: "Votre montant", text: "Un cadeau personnel", label: "Montant en dollars (de 25 $ à 1 000 $)" },
      styleTitle: "Personnalisez-le",
      occasionLabel: "Occasion",
      occasions: [
        { value: "just_because", label: "Juste pour faire plaisir" },
        { value: "new_baby", label: "Nouveau bébé" },
        { value: "baby_shower", label: "Fête prénatale" },
        { value: "birthday", label: "Anniversaire" },
        { value: "holidays", label: "Fêtes de fin d’année" },
        { value: "mothers_day", label: "Fête des Mères" },
        { value: "thank_you", label: "Merci" }
      ],
      designLabel: "Modèle",
      designs: [{ value: "magenta", label: "Magenta" }, { value: "sky", label: "Bleu ciel" }, { value: "sunshine", label: "Soleil" }],
      peopleTitle: "Pour qui?",
      recipientName: "Son prénom",
      recipientEmail: "Son courriel",
      giverName: "Votre nom",
      giverEmail: "Votre courriel",
      message: "Votre message",
      optional: "facultatif",
      when: "Envoyer le",
      whenHint: "Laissez vide pour l’envoyer dès votre confirmation. Les cadeaux datés arrivent le matin, heure de Toronto.",
      agree: "Je prévois payer ce montant lorsqu’une aide sera disponible, et j’ai la permission de cette personne ou je sais que ce courriel lui fera plaisir.",
      submit: "Envoyer mon cadeau",
      sending: "Envoi…",
      preview: {
        label: "Aperçu du certificat",
        title: (name) => `Un coup de main pour ${name}`,
        someone: "un être cher",
        towards: "pour de l’aide à la maison avec Poppynz",
        from: (name) => `Avec toute l’affection de ${name}`,
        you: "vous",
        pledge: "Il s’agit d’une promesse, et non d’une carte prépayée. Elle est payée lorsqu’une aide convenable est disponible."
      },
      thanks: { title: "C’est presque fini! Consultez vos courriels.", text: "Nous vous avons envoyé un lien pour confirmer votre cadeau. Rien n’est envoyé à la personne tant que vous n’avez pas appuyé sur le bouton de ce courriel.", again: "Envoyer un autre cadeau" },
      errors: { invalid: "Veuillez vérifier les renseignements et réessayer.", failed: "Votre cadeau n’a pas pu être envoyé. Veuillez réessayer.", busy: "Beaucoup de cadeaux sont envoyés en ce moment. Veuillez réessayer dans deux ou trois minutes." }
    },
    faq: {
      eyebrow: "Questions",
      title: "Bon à savoir",
      note: "Vous prévoyez des cadeaux pour votre équipe ou une fête prénatale? Écrivez à <a href=\"mailto:support@poppynz.com\">support@poppynz.com</a>.",
      items: [
        { q: "Quand dois-je payer?", a: "Pas aujourd’hui. Lorsqu’une aide convenable est disponible près de la personne, nous vous écrivons au sujet du paiement, et la réservation se fait seulement ensuite." },
        { q: "Combien d’heures mon cadeau couvre-t-il?", a: "Cela dépend. Les aides fixent leur tarif horaire : le cadeau est donc un montant, et non un nombre d’heures. Les frais de réservation et les taxes applicables en sont aussi déduits." },
        { q: "Et s’il n’y a pas d’aide à proximité?", a: "Alors vous ne payez pas. Votre cadeau nous montre aussi où les familles ont besoin d’aide, et donc où chercher de nouvelles aides." },
        { q: "Puis-je changer d’avis?", a: "Oui. C’est une promesse, pas un achat. Écrivez-nous à tout moment avant d’avoir payé." },
        { q: "La personne verra-t-elle mon courriel?", a: "Non. Elle voit votre nom, votre message et le montant. Vous ne verrez pas les réponses qu’elle nous donne." }
      ]
    }
  }
};

import type { Localized } from "./types";

export type DaycareContent = {
  hero: {
    eyebrow: string; title: string; lead: string; primary: string; secondary: string; trust: string;
    video: { src: string; credit: string };
  };
  families: { eyebrow: string; title: string; lead: string; steps: { n: string; icon: string; title: string; text: string }[] };
  notify: {
    eyebrow: string; title: string; lead: string; note: string;
    card: { chip: string; time: string; title: string; rows: { icon: string; text: string }[]; cta: string };
  };
  daycares: { eyebrow: string; title: string; lead: string; cta: string; rows: { n: string; text: string }[]; help: string; alt: string };
  cta: { title: string; text: string; primary: string; secondary: string };
  waitlist: {
    eyebrow: string; title: string; lead: string;
    tabs: { family: string; daycare: string };
    fields: {
      name: string; email: string; phone: string; postalCode: string;
      children: string; childAges: string; startWhen: string;
      daycareName: string; spots: string; agesAccepted: string; notes: string;
      optional: string;
    };
    placeholders: { childAges: string; startWhen: string; agesAccepted: string };
    consent: string; submit: string; sending: string;
    thanks: { title: string; text: string; again: string };
    errors: { invalid: string; failed: string; busy: string };
  };
};

const en: DaycareContent = {
  hero: {
    eyebrow: "Daycare waitlist · Coming soon",
    title: "Find the Perfect Daycare Spot for Your Child",
    lead: "Daycare matching is coming soon. Join the waitlist with your postal code, how many children you have and when you need a place. Once matching opens, we’ll let you know when a nearby daycare has an opening. Joining is free!",
    primary: "Join the waitlist",
    secondary: "I run a daycare",
    trust: "Your details are only shared with a daycare when a spot matches",
    video: { src: "https://videos.pexels.com/video-files/8612324/8612324-hd_1920_1080_25fps.mp4", credit: "Video: Yan Krukau / Pexels" },
  },
  families: {
    eyebrow: "For families",
    title: "Joining the Waitlist Is Simple",
    lead: "Finding reliable daycare shouldn’t be stressful. We’re building one list of families looking in each area, so that once matching opens, daycares with an opening know exactly who to call.",
    steps: [
      { n: "01", icon: "map-marker", title: "Your postal code", text: "So we know which area to watch. We match by distance, not by city name." },
      { n: "02", icon: "child", title: "How many children", text: "And their ages, daycares accept specific age ranges." },
      { n: "03", icon: "calendar", title: "When you need a spot", text: "Your desired start date. Flexible is fine; say so." },
      { n: "04", icon: "bell", title: "How to reach you", text: "Name, email, phone. We only pass these to a daycare with a matching opening." },
    ],
  },
  notify: {
    eyebrow: "What you’ll receive",
    title: "Real Openings, Real Details",
    lead: "Distance, ages accepted, start date and how to get in touch. You contact the daycare directly, we don’t sit in the middle of the conversation.",
    note: "We should be honest: daycare matching hasn’t launched yet, and joining the waitlist doesn’t guarantee a spot. We can’t promise there’s a daycare near you with one. The card above is an example. What we can promise is that you’ll hear first when there is.",
    card: {
      chip: "Example",
      time: "Today, 9:12",
      title: "Maple Lane Home Daycare has 1 opening",
      rows: [
        { icon: "map-marker", text: "L5B · 1.8 km from you" },
        { icon: "child", text: "Ages 18 months – 4 years" },
        { icon: "calendar", text: "From 3 November" },
      ],
      cta: "Contact the daycare",
    },
  },
  daycares: {
    eyebrow: "For daycares",
    title: "Have an <em>Opening</em>? Families Nearby Are Looking.",
    lead: "Join the waitlist with your daycare’s name, how many spots and which ages. When matching opens, families on the waitlist in your area will be notified, no directory to be buried in.",
    cta: "Join as a daycare",
    rows: [
      { n: "01", text: "Daycare name and address" },
      { n: "02", text: "Number of spots and ages accepted" },
      { n: "03", text: "A short description of your daycare and services" },
      { n: "04", text: "Contact details, families reach you directly" },
    ],
    help: "Questions about listing? A real person on our team helps daycares get set up. <a href=\"mailto:support@poppynz.com\">support@poppynz.com</a>",
    alt: "Daycare provider waving",
  },
  cta: {
    title: "Join the Daycare Waitlist",
    text: "Daycare matching is coming soon. Join the waitlist today and we’ll let you know as soon as it opens in your area.",
    primary: "Join as a family",
    secondary: "Join as a daycare",
  },
  waitlist: {
    eyebrow: "Daycare waitlist",
    title: "Join the Waitlist",
    lead: "It takes a minute. We’ll only use these details to tell you about daycare matching, and we only share them with a daycare when a spot matches.",
    tabs: { family: "I’m a family", daycare: "I run a daycare" },
    fields: {
      name: "Your name", email: "Email", phone: "Phone", postalCode: "Postal code",
      children: "How many children", childAges: "Their ages", startWhen: "When you need a spot",
      daycareName: "Daycare name", spots: "Open spots", agesAccepted: "Ages accepted", notes: "Anything else?",
      optional: "optional",
    },
    placeholders: { childAges: "e.g. 18 months and 3 years", startWhen: "e.g. September 2027, or flexible", agesAccepted: "e.g. 18 months to 4 years" },
    consent: "Poppynz may email or call me about daycare matching. I can ask to be removed at any time at support@poppynz.com.",
    submit: "Join the waitlist",
    sending: "Sending…",
    thanks: { title: "You’re on the list!", text: "Thank you. We’ll be in touch when daycare matching opens in your area.", again: "Add another" },
    errors: { invalid: "Please check your email and postal code, and tick the box.", failed: "Something went wrong. Please try again, or email support@poppynz.com.", busy: "Lots of people are signing up right now. Please try again in a couple of minutes." },
  },
};

const fr: DaycareContent = {
  hero: {
    eyebrow: "Liste d’attente garderie · Bientôt",
    title: "Trouvez la place en garderie idéale pour votre enfant",
    lead: "Le jumelage garderie arrive bientôt. Inscrivez-vous sur la liste d’attente avec votre code postal, le nombre d’enfants et la date où vous avez besoin d’une place. Dès l’ouverture du jumelage, nous vous préviendrons quand une garderie près de chez vous aura une place. L’inscription est gratuite!",
    primary: "M’inscrire sur la liste",
    secondary: "Je gère une garderie",
    trust: "Vos coordonnées ne sont transmises à une garderie que lorsqu’une place correspond",
    video: { src: "https://videos.pexels.com/video-files/8612324/8612324-hd_1920_1080_25fps.mp4", credit: "Vidéo : Yan Krukau / Pexels" },
  },
  families: {
    eyebrow: "Pour les familles",
    title: "S’inscrire sur la liste, c’est simple",
    lead: "Trouver une garderie fiable ne devrait pas être stressant. Nous bâtissons une seule liste des familles qui cherchent dans chaque secteur, pour qu’à l’ouverture du jumelage, les garderies ayant une place sachent exactement qui appeler.",
    steps: [
      { n: "01", icon: "map-marker", title: "Votre code postal", text: "Pour savoir quel secteur surveiller. Nous jumelons selon la distance, pas selon le nom de la ville." },
      { n: "02", icon: "child", title: "Combien d’enfants", text: "Et leur âge : les garderies acceptent des tranches d’âge précises." },
      { n: "03", icon: "calendar", title: "Quand vous voulez la place", text: "Votre date de début souhaitée. Une date flexible, c’est très bien; dites-le-nous." },
      { n: "04", icon: "bell", title: "Comment vous joindre", text: "Nom, courriel, téléphone. Nous ne les transmettons qu’à une garderie dont l’ouverture correspond." },
    ],
  },
  notify: {
    eyebrow: "Ce que vous recevrez",
    title: "De vraies places, de vrais détails",
    lead: "Distance, âges acceptés, date de début et façon de joindre la garderie. Vous contactez la garderie directement : nous ne nous plaçons pas au milieu de la conversation.",
    note: "Soyons honnêtes : le jumelage garderie n’est pas encore lancé, et s’inscrire sur la liste ne garantit pas une place. Nous ne pouvons pas promettre qu’une garderie près de chez vous en aura une. La carte ci-dessus est un exemple. Ce que nous pouvons promettre, c’est que vous serez les premiers avertis quand ce sera le cas.",
    card: {
      chip: "Exemple",
      time: "Aujourd’hui, 9 h 12",
      title: "La garderie en milieu familial Maple Lane a 1 place",
      rows: [
        { icon: "map-marker", text: "L5B · à 1,8 km de chez vous" },
        { icon: "child", text: "Âges : 18 mois à 4 ans" },
        { icon: "calendar", text: "À partir du 3 novembre" },
      ],
      cta: "Contacter la garderie",
    },
  },
  daycares: {
    eyebrow: "Pour les garderies",
    title: "Une <em>place</em> à combler? Des familles tout près cherchent.",
    lead: "Inscrivez-vous sur la liste d’attente avec le nom de votre garderie, le nombre de places et les âges acceptés. À l’ouverture du jumelage, les familles inscrites dans votre secteur seront averties, sans répertoire où se faire oublier.",
    cta: "M’inscrire comme garderie",
    rows: [
      { n: "01", text: "Nom et adresse de la garderie" },
      { n: "02", text: "Nombre de places et âges acceptés" },
      { n: "03", text: "Une courte description de votre garderie et de vos services" },
      { n: "04", text: "Coordonnées, les familles vous joignent directement" },
    ],
    help: "Des questions sur l’inscription? Une vraie personne de notre équipe aide les garderies à démarrer. <a href=\"mailto:support@poppynz.com\">support@poppynz.com</a>",
    alt: "Responsable de garderie qui salue de la main",
  },
  cta: {
    title: "Inscrivez-vous sur la liste d’attente",
    text: "Le jumelage garderie arrive bientôt. Inscrivez-vous dès aujourd’hui et nous vous préviendrons dès son ouverture dans votre secteur.",
    primary: "M’inscrire comme famille",
    secondary: "M’inscrire comme garderie",
  },
  waitlist: {
    eyebrow: "Liste d’attente garderie",
    title: "Inscrivez-vous sur la liste",
    lead: "Ça prend une minute. Nous utilisons ces renseignements seulement pour vous parler du jumelage garderie, et nous ne les transmettons à une garderie que lorsqu’une place correspond.",
    tabs: { family: "Je suis une famille", daycare: "Je gère une garderie" },
    fields: {
      name: "Votre nom", email: "Courriel", phone: "Téléphone", postalCode: "Code postal",
      children: "Nombre d’enfants", childAges: "Leur âge", startWhen: "Quand vous avez besoin d’une place",
      daycareName: "Nom de la garderie", spots: "Places libres", agesAccepted: "Âges acceptés", notes: "Autre chose?",
      optional: "facultatif",
    },
    placeholders: { childAges: "p. ex. 18 mois et 3 ans", startWhen: "p. ex. septembre 2027, ou flexible", agesAccepted: "p. ex. de 18 mois à 4 ans" },
    consent: "Poppynz peut m’écrire ou m’appeler au sujet du jumelage garderie. Je peux demander mon retrait en tout temps à support@poppynz.com.",
    submit: "M’inscrire sur la liste",
    sending: "Envoi…",
    thanks: { title: "Vous êtes sur la liste!", text: "Merci. Nous vous écrirons dès l’ouverture du jumelage garderie dans votre secteur.", again: "Ajouter une autre inscription" },
    errors: { invalid: "Vérifiez votre courriel et votre code postal, et cochez la case.", failed: "Une erreur s’est produite. Réessayez, ou écrivez à support@poppynz.com.", busy: "Beaucoup de gens s’inscrivent en ce moment. Réessayez dans deux ou trois minutes." },
  },
};

export const DAYCARE: Localized<DaycareContent> = { en, fr };

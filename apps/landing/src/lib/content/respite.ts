import type { Localized } from "./types";
import { withPolicy } from "../policy.ts";

/**
 * The respite care page (Kay, 2026-12-11). Non-clinical care for a child with ADHD or autism.
 * Never say a program approves Poppynz or guarantees a reimbursement, never give grant amounts,
 * and keep the helper's commission out of the family's price example.
 */
export type RespiteContent = {
  hero: { eyebrow: string; title: string; lead: string; find: string; offer: string; trust: string };
  price: { title: string; rows: { label: string; value: string }[]; total: string; totalValue: string; note: string };
  visit: { eyebrow: string; title: string; lead: string; items: { icon: string; title: string; text: string }[]; note: string };
  choose: { eyebrow: string; title: string; lead: string; steps: { n: string; title: string; text: string }[]; verifiedTitle: string; verified: string[]; ownWords: string };
  pricing: { eyebrow: string; title: string; example: string; text: string; eligibility: string };
  funding: { eyebrow: string; title: string; lead: string; points: string[]; linksTitle: string; links: { label: string; url: string }[]; linksNote: string };
  faq: { eyebrow: string; title: string; note: string; items: { q: string; a: string }[] };
  cta: { title: string; text: string };
  card: { title: string; text: string; link: string };
};

export const RESPITE: Localized<RespiteContent> = withPolicy({
  en: {
    hero: {
      eyebrow: "Respite care",
      title: "A break for you. Familiar support for your child.",
      lead: "Find a respite helper who takes the time to learn your child’s routines, interests and support needs. Poppynz offers reduced booking fees for families arranging respite care for a child with ADHD or autism.",
      find: "Find a respite helper",
      offer: "Offer respite care",
      trust: "Every helper passes a photo ID and enhanced criminal record check"
    },
    price: {
      title: "A respite visit",
      rows: [{ label: "4 hours at $20 an hour", value: "$80.00" }, { label: "Family booking fee ({{rate:respiteFamily}})", value: "{{fee:respiteFamily:8000}}" }],
      total: "You pay",
      totalValue: "{{with:respiteFamily:8000}}",
      note: "Example, before any tax. Each helper sets their own rate."
    },
    visit: {
      eyebrow: "What it looks like",
      title: "An Ordinary Afternoon, Made Easier",
      lead: "Respite is time with someone your child can get to know, so you can rest, run an errand or be with your other children.",
      items: [
        { icon: "la-clock", title: "Familiar routines", text: "Following the snack, screen and bedtime routines your child already knows." },
        { icon: "la-puzzle-piece", title: "Supervised play", text: "Building, drawing or playing the games your child loves, at their pace." },
        { icon: "la-tree", title: "An agreed outing", text: "Going with your child to a park or library you’ve agreed on together." },
        { icon: "la-mug-hot", title: "Time for you", text: "Spending time with your child at home while you take a real break." }
      ],
      note: "Respite care on Poppynz is non-clinical. Helpers don’t provide therapy, assessments or medical care through this service."
    },
    choose: {
      eyebrow: "Choosing a helper",
      title: "Know What We Checked, and What We Didn’t",
      lead: "You choose who comes to your home. Our team reviews each helper’s respite experience before it appears, and profiles keep what we verified apart from what the helper tells you.",
      steps: [
        { n: "01", title: "Search for respite care", text: "See helpers near you with their hourly rate and their experience in their own words." },
        { n: "02", title: "Get to know each other", text: "Message a helper, ask questions and arrange to meet before you book." },
        { n: "03", title: "Share what helps", text: "Once you’re arranging care, tell your helper how your child communicates, what’s hard and what helps them settle. Only the two of you can read it." }
      ],
      verifiedTitle: "When we’ve verified something, the profile says exactly what:",
      verified: ["Child and Youth Care diploma verified", "Respite experience confirmed by reference"],
      ownWords: "Everything else is marked as the helper’s own words. Experience varies from helper to helper, so ask about what matters to your child."
    },
    pricing: {
      eyebrow: "Reduced pricing",
      title: "A Lower Fee for Respite Visits",
      example: "On $80 of respite care, the family booking fee is {{fee:respiteFamily:8000:short}}.",
      text: "That’s {{rate:respiteFamily}} instead of our usual {{rate:family}}. You see the full total, with any tax, before you confirm. The price is the same whether you pay privately or plan to claim it.",
      eligibility: "The reduced fee is for respite care for a child with ADHD or autism. We don’t ask for a diagnosis, medical documents or proof of funding."
    },
    funding: {
      eyebrow: "Receipts and funding",
      title: "A Clear Receipt for Your Records",
      lead: "You can book privately or use your receipt to support a funding claim. Your program decides which services, workers and fees it covers. You may need to pay some or all of the cost yourself.",
      points: [
        "After the care is done and paid for, download a receipt with each visit’s date, hours and rate, who provided the care and what you paid.",
        "Your child’s name is left off unless you add it, and a diagnosis is never shown.",
        "If your program needs its own form signed by the worker, you can ask our team from the receipt.",
        "Getting our reduced fee doesn’t mean you qualify for a program. Families of a child with ADHD can use it too, but autism-specific funding has its own rules."
      ],
      linksTitle: "Check the rules with Ontario",
      links: [
        { label: "Ontario Autism Program", url: "https://www.ontario.ca/page/ontario-autism-program" },
        { label: "Special Services at Home", url: "https://www.ontario.ca/page/special-services-home" }
      ],
      linksNote: "Poppynz isn’t part of these programs and can’t confirm what they’ll cover."
    },
    faq: {
      eyebrow: "Questions",
      title: "Good to Know",
      note: "Something else on your mind? Email <a href=\"mailto:support@poppynz.com\">support@poppynz.com</a>.",
      items: [
        { q: "Do I need a diagnosis or funding to book?", a: "No. We won’t ask you to upload a diagnosis, medical documents or a funding letter." },
        { q: "Is this therapy?", a: "No. It’s non-clinical care: company, supervision and support with everyday routines." },
        { q: "Are all helpers trained in autism or ADHD?", a: "No. Experience varies. Each helper describes theirs, and the profile shows separately anything our team has verified." },
        { q: "Who can see what I share about my child?", a: "The visit notes are only for you and the helper on that booking. They’re never on a public profile or a receipt." }
      ]
    },
    cta: { title: "Ready for a Breather?", text: "Join free and look for someone your child will be glad to see again." },
    card: { title: "Respite care", text: "A break for you and familiar support for a child with ADHD or autism, with a reduced booking fee.", link: "See how it works" }
  },
  fr: {
    hero: {
      eyebrow: "Soins de répit",
      title: "Une pause pour vous. Un soutien familier pour votre enfant.",
      lead: "Trouvez une aide de répit qui prend le temps d’apprendre les routines, les intérêts et les besoins de votre enfant. Poppynz offre des frais de réservation réduits aux familles qui organisent des soins de répit pour un enfant ayant un TDAH ou autiste.",
      find: "Trouver une aide de répit",
      offer: "Offrir des soins de répit",
      trust: "Chaque aide passe une vérification d’identité et une vérification approfondie du casier judiciaire"
    },
    price: {
      title: "Une visite de répit",
      rows: [{ label: "4 heures à 20 $ l’heure", value: "80,00 $" }, { label: "Frais de réservation ({{rate:respiteFamily}})", value: "{{fee:respiteFamily:8000}}" }],
      total: "Vous payez",
      totalValue: "{{with:respiteFamily:8000}}",
      note: "Exemple, avant toute taxe. Chaque aide fixe son propre tarif."
    },
    visit: {
      eyebrow: "À quoi ça ressemble",
      title: "Un après-midi ordinaire, en plus facile",
      lead: "Le répit, c’est du temps avec une personne que votre enfant apprend à connaître, pour que vous puissiez vous reposer, faire une course ou être avec vos autres enfants.",
      items: [
        { icon: "la-clock", title: "Des routines familières", text: "Suivre les routines de collation, d’écran et de coucher que votre enfant connaît déjà." },
        { icon: "la-puzzle-piece", title: "Des jeux surveillés", text: "Construire, dessiner ou jouer à ses jeux préférés, à son rythme." },
        { icon: "la-tree", title: "Une sortie convenue", text: "Accompagner votre enfant au parc ou à la bibliothèque que vous avez choisis ensemble." },
        { icon: "la-mug-hot", title: "Du temps pour vous", text: "Passer du temps avec votre enfant à la maison pendant que vous prenez une vraie pause." }
      ],
      note: "Les soins de répit sur Poppynz sont non cliniques. Les aides n’offrent ni thérapie, ni évaluation, ni soins médicaux dans le cadre de ce service."
    },
    choose: {
      eyebrow: "Choisir une aide",
      title: "Sachez ce que nous avons vérifié, et ce que nous n’avons pas vérifié",
      lead: "Vous choisissez qui vient chez vous. Notre équipe examine l’expérience en répit de chaque aide avant qu’elle soit affichée, et les profils séparent ce que nous avons vérifié de ce que l’aide vous dit.",
      steps: [
        { n: "01", title: "Cherchez des soins de répit", text: "Voyez les aides près de chez vous, leur tarif horaire et leur expérience dans leurs propres mots." },
        { n: "02", title: "Faites connaissance", text: "Écrivez à une aide, posez vos questions et rencontrez-vous avant de réserver." },
        { n: "03", title: "Partagez ce qui aide", text: "Au moment d’organiser les soins, dites à votre aide comment votre enfant communique, ce qui est difficile et ce qui l’aide à se calmer. Seuls vous deux pouvez le lire." }
      ],
      verifiedTitle: "Lorsque nous avons vérifié quelque chose, le profil dit exactement quoi :",
      verified: ["Diplôme en soins à l’enfance et à la jeunesse vérifié", "Expérience en répit confirmée par une référence"],
      ownWords: "Tout le reste est présenté comme les mots de l’aide. L’expérience varie d’une aide à l’autre : posez des questions sur ce qui compte pour votre enfant."
    },
    pricing: {
      eyebrow: "Tarif réduit",
      title: "Des frais moins élevés pour les visites de répit",
      example: "Pour 80 $ de soins de répit, les frais de réservation de la famille sont de {{fee:respiteFamily:8000:short}}.",
      text: "C’est {{rate:respiteFamily}} au lieu de nos {{rate:family}} habituels. Vous voyez le total complet, avec les taxes applicables, avant de confirmer. Le prix est le même que vous payiez de votre poche ou que vous prévoyiez faire une demande de remboursement.",
      eligibility: "Les frais réduits s’appliquent aux soins de répit pour un enfant ayant un TDAH ou autiste. Nous ne demandons ni diagnostic, ni document médical, ni preuve de financement."
    },
    funding: {
      eyebrow: "Reçus et financement",
      title: "Un reçu clair pour vos dossiers",
      lead: "Vous pouvez réserver de façon privée ou utiliser votre reçu à l’appui d’une demande de financement. Votre programme décide des services, des travailleurs et des frais qu’il couvre. Il se peut que vous deviez payer une partie ou la totalité du coût.",
      points: [
        "Une fois les soins fournis et payés, téléchargez un reçu indiquant la date, les heures et le tarif de chaque visite, qui a fourni les soins et ce que vous avez payé.",
        "Le nom de votre enfant n’y figure pas, sauf si vous l’ajoutez, et un diagnostic n’est jamais affiché.",
        "Si votre programme exige son propre formulaire signé par l’aide, vous pouvez le demander à notre équipe à partir du reçu.",
        "Profiter de nos frais réduits ne signifie pas que vous êtes admissible à un programme. Les familles d’un enfant ayant un TDAH peuvent aussi en profiter, mais le financement propre à l’autisme a ses propres règles."
      ],
      linksTitle: "Vérifiez les règles auprès de l’Ontario",
      links: [
        { label: "Programme ontarien des services en matière d’autisme", url: "https://www.ontario.ca/fr/page/programme-ontarien-des-services-en-matiere-dautisme" },
        { label: "Services particuliers à domicile", url: "https://www.ontario.ca/fr/page/services-particuliers-domicile" }
      ],
      linksNote: "Poppynz ne fait pas partie de ces programmes et ne peut pas confirmer ce qu’ils couvriront."
    },
    faq: {
      eyebrow: "Questions",
      title: "Bon à savoir",
      note: "Une autre question? Écrivez à <a href=\"mailto:support@poppynz.com\">support@poppynz.com</a>.",
      items: [
        { q: "Faut-il un diagnostic ou du financement pour réserver?", a: "Non. Nous ne vous demanderons pas de téléverser un diagnostic, des documents médicaux ou une lettre de financement." },
        { q: "Est-ce une thérapie?", a: "Non. Ce sont des soins non cliniques : de la compagnie, de la surveillance et du soutien dans les routines du quotidien." },
        { q: "Toutes les aides sont-elles formées en autisme ou en TDAH?", a: "Non. L’expérience varie. Chaque aide décrit la sienne, et le profil indique séparément ce que notre équipe a vérifié." },
        { q: "Qui peut voir ce que je partage sur mon enfant?", a: "Les notes de visite sont réservées à vous et à l’aide de cette réservation. Elles ne figurent jamais sur un profil public ni sur un reçu." }
      ]
    },
    cta: { title: "Prêts à souffler un peu?", text: "Inscrivez-vous gratuitement et cherchez une personne que votre enfant aura hâte de revoir." },
    card: { title: "Soins de répit", text: "Une pause pour vous et un soutien familier pour un enfant ayant un TDAH ou autiste, avec des frais de réservation réduits.", link: "Voir comment ça marche" }
  }
});

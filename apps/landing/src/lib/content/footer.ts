import { APP, type PageKey } from "../site";
import type { Localized } from "./types";

/** A footer link: a page of this site, a URL, or (`contact`) the button that opens the contact dialog. */
export type FooterLink = { label: string; page?: PageKey; hash?: string; url?: string; contact?: true };
export type FooterContent = {
  tagline: string;
  trust: string;
  /** Company name, then the postal address one line per entry. */
  address: string[];
  phone: string;
  email: string;
  columns: { heading: string; links: FooterLink[] }[];
  copyright: string;
  /** Second line of the footer bottom, before the heart. */
  madeWith: string;
  /** Accessibility line (text pack #39). */
  accessibility: string[];
};

export const FOOTER: Localized<FooterContent> = {
  en: {
    tagline: "Vetted Mom Helpers for Canadian families. Trust runs both ways.",
    trust: "Background-checked · Encrypted messaging",
    address: ["Full St3am Ahead Inc. (Poppynz)", "200 Bay Street, Suite 1200, Office 1338", "Toronto, ON M5J 2J2"],
    phone: "647-792-7762",
    email: "support@poppynz.com",
    columns: [
      { heading: "Poppynz", links: [
        { label: "For families", page: "families" }, { label: "For helpers", page: "helpers" }, { label: "Respite care", page: "respite" }, { label: "Gift a Helper", page: "gift" },
        { label: "Safety & trust", page: "safety" }, { label: "Daycare waitlist", page: "daycare" },
        { label: "Pricing & fees", page: "families", hash: "fees" }, { label: "Blog", page: "blog" } ] },
      { heading: "Support", links: [
        { label: "Help & FAQ", page: "families", hash: "faq" }, { label: "Contact", contact: true },
        { label: "Sign in", url: APP.signIn }, { label: "Refer someone", url: APP.signIn } ] },
      { heading: "Legal", links: [
        { label: "Privacy Policy", page: "privacy" }, { label: "Terms of Service", page: "terms" }, { label: "Service Agreement", page: "agreement" } ] },
    ],
    copyright: "© 2026 Full St3am Ahead Inc. dba Poppynz",
    madeWith: "Made with care in Canada",
    accessibility: ["Need this information in another format?", "Contact us at support@poppynz.com or 647-792-7762."],
  },
  fr: {
    tagline: "Des aides familiales vérifiées pour les familles canadiennes. La confiance va dans les deux sens.",
    trust: "Vérification des antécédents · Messagerie chiffrée",
    address: ["Full St3am Ahead Inc. (Poppynz)", "200, rue Bay, bureau 1200, local 1338", "Toronto (Ontario) M5J 2J2"],
    phone: "647-792-7762",
    email: "support@poppynz.com",
    columns: [
      { heading: "Poppynz", links: [
        { label: "Pour les familles", page: "families" }, { label: "Pour les aides", page: "helpers" }, { label: "Soins de répit", page: "respite" }, { label: "Offrir de l’aide", page: "gift" },
        { label: "Sécurité et confiance", page: "safety" }, { label: "Liste d'attente garderie", page: "daycare" },
        { label: "Tarifs et frais", page: "families", hash: "fees" }, { label: "Blogue", page: "blog" } ] },
      { heading: "Soutien", links: [
        { label: "Aide et FAQ", page: "families", hash: "faq" }, { label: "Nous joindre", contact: true },
        { label: "Connexion", url: APP.signIn }, { label: "Recommander quelqu’un", url: APP.signIn } ] },
      { heading: "Mentions légales", links: [
        { label: "Politique de confidentialité", page: "privacy" }, { label: "Conditions d’utilisation", page: "terms" }, { label: "Entente de service", page: "agreement" } ] },
    ],
    copyright: "© 2026 Full St3am Ahead Inc., faisant affaire sous le nom Poppynz",
    madeWith: "Conçu avec soin au Canada",
    accessibility: ["Vous avez besoin de cette information dans un autre format?", "Écrivez-nous à support@poppynz.com ou appelez le 647-792-7762."],
  },
};

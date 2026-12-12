import type { PageKey } from "../site";
import type { Localized } from "./types";

export type HeaderContent = {
  brand: string;
  /** `hash` points at a section of the page, e.g. the home page's Eight Arms Club. */
  nav: { page: PageKey; label: string; badge?: string; hash?: string }[];
  signIn: string;
  getStarted: string;
  langLabels: { en: string; fr: string };
};

export const HEADER: Localized<HeaderContent> = {
  en: {
    brand: "poppynz",
    nav: [
      { page: "families", label: "For families" },
      { page: "helpers", label: "For helpers" },
      { page: "respite", label: "Respite care" },
      { page: "safety", label: "Safety & trust" },
      { page: "daycare", label: "Daycare waitlist", badge: "Coming soon" },
      { page: "blog", label: "Blog" },
      { page: "home", hash: "eight-arms-club", label: "Eight Arms Club" },
      { page: "gift", label: "Gift a Helper" },
    ],
    signIn: "Sign in",
    getStarted: "Get started",
    langLabels: { en: "EN", fr: "FR" },
  },
  fr: {
    brand: "poppynz",
    nav: [
      { page: "families", label: "Pour les familles" },
      { page: "helpers", label: "Pour les aides" },
      { page: "respite", label: "Soins de répit" },
      { page: "safety", label: "Sécurité et confiance" },
      { page: "daycare", label: "Liste d'attente garderie", badge: "Bientôt" },
      { page: "blog", label: "Blogue" },
      { page: "home", hash: "eight-arms-club", label: "Club des huit bras" },
      { page: "gift", label: "Offrir de l’aide" },
    ],
    signIn: "Connexion",
    getStarted: "Commencer",
    langLabels: { en: "EN", fr: "FR" },
  },
};

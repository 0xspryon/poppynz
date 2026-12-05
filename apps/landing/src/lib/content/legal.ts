import type { Localized } from "./types";
import { agreementEn, privacyEn, termsEn } from "./legal-en";
import { agreementFr, privacyFr, termsFr } from "./legal-fr";

/**
 * The three legal documents — Privacy Policy, Terms of Service and Payment Policy, and Service
 * Agreement. All three share one shape (a titled, numbered list of sections), rendered by
 * components/LegalDoc.svelte. The text itself lives in legal-en.ts and legal-fr.ts.
 */

export type LegalDocKey = "privacy" | "terms" | "agreement";
export const LEGAL_DOCS: LegalDocKey[] = ["privacy", "terms", "agreement"];

/** A named group of list items inside one section (the design's `.legal-sub`). */
export type LegalSub = { title: string; items: string[] };

/**
 * One numbered block (the design's `.legal-sec`). `n` is the pill the design prints beside the
 * heading, or null for a section the design leaves unnumbered (the Privacy Policy's closing
 * "Key Considerations for Canadian Privacy"). Every other field is optional because the designs
 * use them in different combinations: a lead paragraph, named sub-lists, a flat tick list, and a
 * closing emphasised line.
 */
export type LegalSection = {
  n: string | null;
  title: string;
  lead?: string;
  subs?: LegalSub[];
  items?: string[];
  tail?: string;
};

export type LegalDoc = {
  /** The h1, and the label of this document's pill in the three-way tab switcher. */
  title: string;
  intro: string;
  /** "Last updated ..." for the policies, "Effective date: ..." for the agreement. */
  note: string;
  sections: LegalSection[];
};

/** The chrome every legal page shares, independent of which document is being shown. */
export type LegalCommon = { eyebrow: string; tocLabel: string; contact: string; contactEmail: string };


export const LEGAL_COMMON: Localized<LegalCommon> = {
  en: {
    eyebrow: "Full St3am Ahead Inc. · Poppynz",
    tocLabel: "On this page",
    contact: "Questions about this document? We\u2019re happy to help.",
    contactEmail: "support@poppynz.com",
  },
  fr: {
    eyebrow: "Full St3am Ahead Inc. · Poppynz",
    tocLabel: "Sur cette page",
    contact: "Des questions sur ce document ? Nous sommes là pour vous aider.",
    contactEmail: "support@poppynz.com",
  },
};

export const LEGAL: Record<LegalDocKey, Localized<LegalDoc>> = {
  privacy: { en: privacyEn, fr: privacyFr },
  terms: { en: termsEn, fr: termsFr },
  agreement: { en: agreementEn, fr: agreementFr },
};

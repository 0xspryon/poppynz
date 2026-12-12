/**
 * Fee figures in the copy. Content strings never spell a fee out; they carry a placeholder that is
 * filled from this build's policy (policy-env.ts), so the site can't quote a fee the app doesn't
 * charge:
 *
 *   {{rate:family}}            the fee as a percentage: "5%", "5 %" in French
 *   {{keeps:helper}}           what is left of 100%: "85%"
 *   {{fee:family:8400}}        the fee on $84.00: "$4.20"
 *   {{with:family:8400}}       $84.00 plus the fee: "$88.20"
 *   {{less:helper:8400}}       $84.00 minus the fee: "$71.40"
 *   {{gross:helper:2500}}      the listed rate that leaves $25.00 after the fee, rounded up to the
 *                              next 50 cents: "$29.50"
 *
 * The party is family, helper, majordomo or respiteFamily; amounts are in cents. Add `:short` to
 * drop ".00" ("$2"). French gets a no-break space before "%" and "$": a literal one in strings,
 * `&nbsp;` in the blog's HTML bodies.
 */
import type { Lang, Localized } from './content/types';
import type { LandingPolicy } from './policy-env.ts';

declare const __LANDING_POLICY__: LandingPolicy;

/** This build's fees and origin (vite.config.ts defines it from the environment). */
export const POLICY: LandingPolicy = __LANDING_POLICY__;

const PARTY = {
  family: 'familyFeeBps',
  helper: 'helperFeeBps',
  majordomo: 'majordomoFeeBps',
  respiteFamily: 'respiteFamilyFeeBps'
} as const;
type Party = keyof typeof PARTY;

const TOKEN = /\{\{(rate|keeps|fee|with|less|gross):([A-Za-z]+)(?::(\d+))?(:short)?\}\}/g;

/** Cents of `bps` on an amount, rounded half up like the app's own billing. */
const feeOn = (cents: number, bps: number) => Math.floor((cents * bps + 5000) / 10_000);

export function fillPolicy(
  text: string,
  lang: Lang,
  options: { html?: boolean; policy?: LandingPolicy } = {}
): string {
  const policy = options.policy ?? POLICY;
  const space = options.html ? '&nbsp;' : ' ';
  const number = (value: number, digits: number) => {
    const [whole = '0', decimals] = value.toFixed(digits).split('.');
    const grouped = whole.replace(/\B(?=(\d{3})+$)/g, lang === 'fr' ? space : ',');
    return decimals ? `${grouped}${lang === 'fr' ? ',' : '.'}${decimals}` : grouped;
  };
  const percent = (bps: number) => {
    const shown = number(bps / 100, bps % 100 === 0 ? 0 : bps % 10 === 0 ? 1 : 2);
    return lang === 'fr' ? `${shown}${space}%` : `${shown}%`;
  };
  const money = (cents: number, short: boolean) => {
    const shown = number(cents / 100, short && cents % 100 === 0 ? 0 : 2);
    return lang === 'fr' ? `${shown}${space}$` : `$${shown}`;
  };
  return text.replace(
    TOKEN,
    (token: string, kind: string, who: string, amount: string | undefined, short?: string) => {
      if (!(who in PARTY)) throw new Error(`fillPolicy(): unknown party in ${token}`);
      const bps = policy[PARTY[who as Party]];
      if (kind === 'rate') return percent(bps);
      if (kind === 'keeps') return percent(10_000 - bps);
      if (amount === undefined) throw new Error(`fillPolicy(): ${token} needs an amount in cents`);
      const cents = Number(amount);
      const fee = feeOn(cents, bps);
      if (kind === 'fee') return money(fee, Boolean(short));
      if (kind === 'with') return money(cents + fee, Boolean(short));
      if (kind === 'less') return money(cents - fee, Boolean(short));
      // gross: the smallest listed rate, in 50-cent steps, that leaves `cents` after the fee.
      if (bps >= 10_000) throw new Error(`fillPolicy(): ${token} has no answer at a 100% fee`);
      let gross = Math.ceil(cents / 50) * 50;
      while (gross - feeOn(gross, bps) < cents) gross += 50;
      return money(gross, Boolean(short));
    }
  );
}

const fillDeep = (value: unknown, lang: Lang): unknown => {
  if (typeof value === 'string') return fillPolicy(value, lang);
  if (Array.isArray(value)) return value.map((item) => fillDeep(item, lang));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fillDeep(item, lang)])
    );
  }
  return value;
};

/** A content object with every fee placeholder filled, in each language's format. */
export const withPolicy = <T>(content: Localized<T>): Localized<T> => ({
  en: fillDeep(content.en, 'en') as T,
  fr: fillDeep(content.fr, 'fr') as T
});

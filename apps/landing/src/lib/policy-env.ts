/**
 * The fees the copy quotes, read from the build's environment.
 *
 * The site is prerendered, so these are fixed when the image is built: the landing build gets the
 * same variables the api runs with (compose.dokploy.yml passes them as build args), and a fee
 * changed there shows here at the next deploy. Unset means the default, which must equal the one in
 * packages/env/src/index.ts (packages/env/src/landing-policy.test.ts keeps them equal). A malformed
 * value fails the build: a page quoting a wrong fee is worse than no deploy.
 *
 * No imports: vite.config.ts loads this file before anything is built.
 */
export type LandingPolicy = {
  /** Basis points added to what a family pays. */
  familyFeeBps: number;
  /** Basis points kept from what a helper earns. */
  helperFeeBps: number;
  /** The same, for an active Majordomo. */
  majordomoFeeBps: number;
  /** The family's fee on respite care. */
  respiteFamilyFeeBps: number;
  /** Where this build is served, e.g. https://staging.poppynz.com (share links). */
  siteOrigin: string;
};

/** Each fee: the variable it is read from (the api's own name) and its default. */
const FEES = {
  familyFeeBps: ['CONTRACT_FAMILY_COMMISSION_BPS', 500],
  helperFeeBps: ['CONTRACT_PROVIDER_COMMISSION_BPS', 1500],
  majordomoFeeBps: ['CONTRACT_MAJORDOMO_COMMISSION_BPS', 1200],
  respiteFamilyFeeBps: ['CONTRACT_RESPITE_FAMILY_COMMISSION_BPS', 250]
} as const;
type FeeKey = keyof typeof FEES;
const FEE_KEYS = Object.keys(FEES) as FeeKey[];

export const LANDING_POLICY_DEFAULTS: LandingPolicy = {
  familyFeeBps: FEES.familyFeeBps[1],
  helperFeeBps: FEES.helperFeeBps[1],
  majordomoFeeBps: FEES.majordomoFeeBps[1],
  respiteFamilyFeeBps: FEES.respiteFamilyFeeBps[1],
  siteOrigin: 'https://poppynz.com'
};

/** The variable each fee is read from. */
export const LANDING_POLICY_VARIABLES: Record<FeeKey, string> = {
  familyFeeBps: FEES.familyFeeBps[0],
  helperFeeBps: FEES.helperFeeBps[0],
  majordomoFeeBps: FEES.majordomoFeeBps[0],
  respiteFamilyFeeBps: FEES.respiteFamilyFeeBps[0]
};

const basisPoints = (name: string, raw: string | undefined, fallback: number) => {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw.trim());
  if (!Number.isInteger(value) || value < 0 || value > 10_000) {
    throw new Error(
      `${name} must be a whole number of basis points between 0 and 10000, got "${raw}"`
    );
  }
  return value;
};

export function policyFromEnv(env: Record<string, string | undefined>): LandingPolicy {
  const origin = env.SITE_ORIGIN?.trim().replace(/\/+$/, '');
  if (origin && !/^https?:\/\/[^/\s]+$/.test(origin)) {
    throw new Error(
      `SITE_ORIGIN must be an origin like https://poppynz.com, got "${env.SITE_ORIGIN}"`
    );
  }
  const policy = {
    ...LANDING_POLICY_DEFAULTS,
    siteOrigin: origin || LANDING_POLICY_DEFAULTS.siteOrigin
  };
  for (const key of FEE_KEYS) {
    const [name, fallback] = FEES[key];
    policy[key] = basisPoints(name, env[name], fallback);
  }
  return policy;
}

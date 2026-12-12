/**
 * Fee rates by service type (Kay, 2026-12-11). Respite care has reduced fees:
 * 2.5% for the family and 10% for the helper, beside 5% and 15% for standard
 * care. A contract's rates are frozen when it is accepted, and every visit
 * carries its service type, so a later price change never touches an existing
 * booking or receipt. Pure and browser-safe.
 */
import { applyBps } from './rounding';

export const SERVICE_TYPES = ['standard', 'respite'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

/** Anything unmarked is standard care (everything booked before respite). */
export const serviceTypeOf = (value: string | null | undefined): ServiceType =>
  value === 'respite' ? 'respite' : 'standard';

export type FeeRates = { readonly familyFeeBps: number; readonly providerCommissionBps: number };

/** A contract's frozen rates (the contract_billing row, or the policy). */
export type ContractFeeRates = FeeRates & {
  readonly respiteFamilyFeeBps: number;
  readonly respiteProviderCommissionBps: number;
};

export const feeRatesFor = (
  rates: ContractFeeRates,
  serviceType: string | null | undefined
): FeeRates =>
  serviceTypeOf(serviceType) === 'respite'
    ? {
        familyFeeBps: rates.respiteFamilyFeeBps,
        providerCommissionBps: rates.respiteProviderCommissionBps
      }
    : { familyFeeBps: rates.familyFeeBps, providerCommissionBps: rates.providerCommissionBps };

/** The respite commission never exceeds the helper's own rate. */
export const respiteCommissionBps = (respiteBps: number, helperBps: number) =>
  Math.min(respiteBps, helperBps);

/** A part of a charge and the rates it is charged at. */
export type FeePart = FeeRates & { readonly cents: number };

const feeOver = (parts: ReadonlyArray<{ cents: number; bps: number }>) => {
  const byRate = new Map<number, number>();
  for (const part of parts) byRate.set(part.bps, (byRate.get(part.bps) ?? 0) + part.cents);
  return {
    cents: [...byRate].reduce((total, [bps, cents]) => total + applyBps(cents, bps), 0),
    // The one rate charged, or null when the parts were charged at several.
    bps: byRate.size === 1 ? [...byRate.keys()][0]! : null
  };
};

/**
 * The fees over the parts of one charge: worked out per rate (with the one
 * rounding rule), then added up. With a single rate this is exactly
 * `applyBps(total, rate)`, what every charge before respite used.
 */
export const feesOver = (parts: ReadonlyArray<FeePart>) => {
  const family = feeOver(parts.map((p) => ({ cents: p.cents, bps: p.familyFeeBps })));
  const commission = feeOver(parts.map((p) => ({ cents: p.cents, bps: p.providerCommissionBps })));
  return {
    familyFeeCents: family.cents,
    familyFeeBps: family.bps,
    providerCommissionCents: commission.cents,
    providerCommissionBps: commission.bps
  };
};

/** A carried-in amount takes the highest rate in its charge: the standard one
 * as soon as any visit is standard, respite's when they all are. */
export const carryRates = (parts: ReadonlyArray<FeeRates>, fallback: FeeRates): FeeRates =>
  parts.length === 0
    ? fallback
    : {
        familyFeeBps: Math.max(...parts.map((p) => p.familyFeeBps)),
        providerCommissionBps: Math.max(...parts.map((p) => p.providerCommissionBps))
      };

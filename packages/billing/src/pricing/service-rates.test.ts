import { describe, expect, it } from 'bun:test';
import {
  carryRates,
  feeRatesFor,
  feesOver,
  respiteCommissionBps,
  serviceTypeOf,
  type ContractFeeRates
} from './service-rates';

/** Which rates a visit is charged at: its own service type's, out of the
 * contract's frozen four (5% / 15% standard, 2.5% / 10% respite). */
const STANDARD_HELPER: ContractFeeRates = {
  familyFeeBps: 500,
  providerCommissionBps: 1500,
  respiteFamilyFeeBps: 250,
  respiteProviderCommissionBps: 1000
};
/** The four rates as a contract freezes them for a helper at `helperBps`. */
const frozenFor = (helperBps: number): ContractFeeRates => ({
  ...STANDARD_HELPER,
  providerCommissionBps: helperBps,
  respiteProviderCommissionBps: respiteCommissionBps(1000, helperBps)
});

describe('serviceTypeOf', () => {
  it('reads only the respite marker; everything else is standard care', () => {
    expect(serviceTypeOf('respite')).toBe('respite');
    for (const value of ['standard', undefined, null, '', 'Respite', 'RESPITE', 'respite ']) {
      expect(serviceTypeOf(value)).toBe('standard');
    }
  });
});

describe('feeRatesFor', () => {
  it('gives a respite visit the respite rates and any other the standard ones', () => {
    expect(feeRatesFor(STANDARD_HELPER, 'respite')).toEqual({
      familyFeeBps: 250,
      providerCommissionBps: 1000
    });
    for (const type of ['standard', undefined, null, 'unknown']) {
      expect(feeRatesFor(STANDARD_HELPER, type)).toEqual({
        familyFeeBps: 500,
        providerCommissionBps: 1500
      });
    }
  });

  it('charges a snapshot without the marker as standard care (the replacement bug)', () => {
    // A service item copied without `serviceType` lost the respite rates.
    const copied: { serviceType?: 'respite' } = {};
    expect(feeRatesFor(STANDARD_HELPER, copied.serviceType).providerCommissionBps).toBe(1500);
    expect(feeRatesFor(STANDARD_HELPER, 'respite').providerCommissionBps).toBe(1000);
  });

  it('a Majordomo on 12% keeps respite’s lower 10%', () => {
    const rates = frozenFor(1200);
    expect(feeRatesFor(rates, 'standard').providerCommissionBps).toBe(1200);
    expect(feeRatesFor(rates, 'respite')).toEqual({
      familyFeeBps: 250,
      providerCommissionBps: 1000
    });
  });

  it('a Majordomo below the respite rate pays their own rate on respite too', () => {
    const rates = frozenFor(800);
    expect(feeRatesFor(rates, 'standard').providerCommissionBps).toBe(800);
    expect(feeRatesFor(rates, 'respite').providerCommissionBps).toBe(800);
    // The family's fee does not depend on the helper's title.
    expect(feeRatesFor(rates, 'respite').familyFeeBps).toBe(250);
    expect(feeRatesFor(frozenFor(0), 'respite').providerCommissionBps).toBe(0);
  });

  it('turns into the money: $80 of respite with a Majordomo on 8% leaves $73.60', () => {
    const fees = feesOver([{ cents: 8000, ...feeRatesFor(frozenFor(800), 'respite') }]);
    expect(fees).toEqual({
      familyFeeCents: 200,
      familyFeeBps: 250,
      providerCommissionCents: 640,
      providerCommissionBps: 800
    });
  });
});

describe('carryRates', () => {
  it('uses the fallback with no visits, else the highest rate among them', () => {
    const standard = feeRatesFor(STANDARD_HELPER, 'standard');
    const respite = feeRatesFor(STANDARD_HELPER, 'respite');
    expect(carryRates([], standard)).toEqual(standard);
    expect(carryRates([respite, respite], standard)).toEqual(respite);
    expect(carryRates([respite, standard], respite)).toEqual(standard);
  });
});

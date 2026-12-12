import { describe, expect, it } from 'bun:test';
import { ContractBillingRepo, type ContractServiceItem } from '@repo/db';
import { Effect } from 'effect';
import { feeRatesFor, feesOver, quoteContractAmounts, respiteCommissionBps } from '../pricing';
import { splitCycleCharge } from '../pricing';
import { at, CYCLE_1, makeWorld } from './test-world';

/** Respite care's reduced fees (Kay, 2026-12-11): 2.5% family, 10% helper,
 * beside 5% and 15%; per visit, frozen at acceptance. */
const RATES = {
  familyFeeBps: 500,
  providerCommissionBps: 1500,
  respiteFamilyFeeBps: 250,
  respiteProviderCommissionBps: 1000
};
const part = (cents: number, type: 'standard' | 'respite') => ({
  cents,
  ...feeRatesFor(RATES, type)
});
const BEFORE = new Date('2026-10-25T12:00:00.000Z');
const service = (
  id: string,
  name: string,
  weekday: number,
  serviceType?: 'respite'
): ContractServiceItem => ({
  serviceId: id,
  name,
  ...(serviceType ? { serviceType } : {}),
  listedRateCents: 4000,
  rateCents: 4000,
  currency: 'CAD',
  // Two hours at $40: $80.
  sessions: [{ weekday: weekday as 0, startMinutes: 600, endMinutes: 720 }],
  expectations: ''
});

describe('the acceptance examples, before tax', () => {
  it('$80 of standard care: family $84, helper $68, Poppynz $16', () => {
    const fees = feesOver([part(8000, 'standard')]);
    expect(8000 + fees.familyFeeCents).toBe(8400);
    expect(8000 - fees.providerCommissionCents).toBe(6800);
    expect(fees.familyFeeCents + fees.providerCommissionCents).toBe(1600);
  });
  it('$80 of respite care: family $82, helper $72, Poppynz $10', () => {
    const fees = feesOver([part(8000, 'respite')]);
    expect(8000 + fees.familyFeeCents).toBe(8200);
    expect(8000 - fees.providerCommissionCents).toBe(7200);
    expect(fees.familyFeeCents + fees.providerCommissionCents).toBe(1000);
  });
  it('several types: fees per type, then added up; no single percentage', () => {
    expect(feesOver([part(8000, 'standard'), part(8000, 'respite')])).toEqual({
      familyFeeCents: 600,
      familyFeeBps: null,
      providerCommissionCents: 2000,
      providerCommissionBps: null
    });
  });
  it('a Majordomo keeps the lower respite rate, and never pays more than their own', () => {
    expect(respiteCommissionBps(1000, 1200)).toBe(1000);
    expect(respiteCommissionBps(1000, 800)).toBe(800);
  });
  it('refuses parts that do not add up to the charge', () => {
    expect(() =>
      quoteContractAmounts({
        serviceCents: 8000,
        parts: [part(7999, 'respite')],
        ...feeRatesFor(RATES, 'standard'),
        snapshot: { rules: [], rates: [], registrations: [] } as never,
        on: '2026-12-11',
        familyProvince: 'ON',
        helperProvince: 'ON'
      })
    ).toThrow('add up');
  });
});

describe('the split with different rates', () => {
  const session = (id: string, cents: number, type?: 'standard' | 'respite') => ({
    sessionId: id,
    startsAt: new Date(`2026-11-0${id}T10:00:00Z`),
    slot: id,
    valueCents: cents,
    ...(type ? feeRatesFor(RATES, type) : {})
  });
  const split = (
    sessions: Array<ReturnType<typeof session>>,
    fee: number,
    commission: number,
    carriedInCents = 0
  ) =>
    splitCycleCharge({
      sessions,
      carriedInCents,
      serviceTaxLines: [],
      familyFeeCents: fee,
      familyFeeTaxLines: [],
      providerCommissionCents: commission,
      providerCommissionTaxLines: [],
      compensationTaxLines: []
    });

  it('gives each visit its own fee and commission', () => {
    const result = split([session('1', 8000, 'standard'), session('2', 8000, 'respite')], 600, 2000);
    expect(result.sessions.map((s) => [s.familyFeeCents, s.commissionCents])).toEqual([
      [400, 1200],
      [200, 800]
    ]);
  });
  it('is the same split as before with one rate, to the cent', () => {
    for (const type of ['standard', 'respite'] as const) {
      for (const values of [[6250, 6250], [3333, 1, 9999], [101, 77, 5003]]) {
        const withRates = values.map((v, i) => session(String(i + 1), v, type));
        const without = values.map((v, i) => session(String(i + 1), v));
        expect(split(withRates, 625, 1875, 30)).toEqual(split(without, 625, 1875, 30));
      }
    }
  });
});

describe('a contract with respite and standard care, hold to capture', () => {
  const mixed = {
    version: {
      services: [service('r', 'Respite care', 0, 'respite'), service('c', 'Childcare', 2)]
    }
  };
  it('charges each visit at its own rates and freezes them', async () => {
    const world = makeWorld(mixed);
    await world.step(BEFORE);
    expect(world.sessions().slice(0, 2).map((s) => [s.serviceName, s.serviceType])).toEqual([
      ['Respite care', 'respite'],
      ['Childcare', 'standard']
    ]);
    await world.step(at(CYCLE_1.holdAt, 5));
    await world.step(at(CYCLE_1.captureAt, 1));
    const [cycle] = await world.cycles();
    // $160 + $6.00 fee + 13% HST on the fee; helper −$20.00 and its 5% GST.
    expect(cycle).toMatchObject({
      status: 'captured',
      familyFeeCents: 600,
      familyFeeBps: null,
      providerCommissionCents: 2000,
      providerCommissionBps: null,
      capturedCents: 16000 + 600 + 78,
      providerShareCents: 16000 - 2000 - 100
    });
    const charges = world.billingState.charges;
    expect(charges.map((c) => [c.familyFeeCents, c.commissionCents])).toEqual([
      [200, 800],
      [400, 1200]
    ]);
    expect(charges.reduce((t, c) => t + c.familyTotalCents, 0)).toBe(16678);
    // Retries never charge, split or ledger anything twice.
    await world.step(at(CYCLE_1.captureAt, 20));
    expect(world.billingState.charges).toHaveLength(2);
    expect(world.payments.size).toBe(1);
  });

  it('drops only the cancelled visit’s fee from the capture', async () => {
    const world = makeWorld(mixed);
    await world.step(BEFORE);
    await world.step(at(CYCLE_1.holdAt, 5));
    const respite = world.sessions().find((s) => s.serviceType === 'respite')!;
    await world.run(
      ContractBillingRepo.pipe(
        Effect.flatMap((repo) =>
          repo.setSessionMoneyState(respite.id, {
            from: ['scheduled'],
            status: 'cancelled',
            compensationCents: 0
          })
        ),
        Effect.provide(world.layer)
      )
    );
    await world.step(at(CYCLE_1.captureAt, 1));
    const [cycle] = await world.cycles();
    expect(cycle).toMatchObject({ familyFeeCents: 400, familyFeeBps: 500, capturedCents: 8452 });
  });

  it('an all-respite contract: $80 care, $2 fee, helper $72 before tax', async () => {
    const world = makeWorld({ version: { services: [service('r', 'Respite care', 0, 'respite')] } });
    await world.step(BEFORE);
    await world.step(at(CYCLE_1.holdAt, 5));
    await world.step(at(CYCLE_1.captureAt, 1));
    expect((await world.cycles())[0]).toMatchObject({
      serviceCents: 8000,
      familyFeeCents: 200,
      familyFeeBps: 250,
      providerCommissionCents: 800,
      capturedCents: 8226
    });
  });
});

import { describe, expect, it } from 'bun:test';
import type { ContractServiceItem, SessionCharge, SessionRecord } from '@repo/db';
import { Effect } from 'effect';
import {
  careReceiptLine,
  careReceiptPdf,
  findCareReceipt,
  type CareReceiptState
} from './care-receipt';
import type { SessionMoney } from './session-money';
import { at, CYCLE_1, makeWorld } from './test-world';

const BEFORE = new Date('2026-10-25T12:00:00.000Z');
const AFTER = new Date('2026-11-06T12:00:00.000Z');
const service = (id: string, name: string, weekday: number, respite: boolean): ContractServiceItem => ({
  serviceId: id,
  name,
  ...(respite ? { serviceType: 'respite' as const } : {}),
  listedRateCents: 4000,
  rateCents: 4000,
  currency: 'CAD',
  sessions: [{ weekday: weekday as 0, startMinutes: 600, endMinutes: 720 }],
  expectations: 'Never print this: likes trains, hates vacuum cleaners'
});
const captured = async (services: Array<ContractServiceItem>) => {
  const world = makeWorld({ version: { services } });
  await world.step(BEFORE);
  await world.step(at(CYCLE_1.holdAt, 5));
  await world.step(at(CYCLE_1.captureAt, 1));
  return world;
};
const receiptOf = (
  world: ReturnType<typeof makeWorld>,
  now: Date,
  viewer = 'family-1'
): Promise<CareReceiptState> =>
  world.run(
    findCareReceipt([...world.payments.values()][0]!.id, viewer, now).pipe(
      Effect.provide(world.layer)
    ) as Effect.Effect<CareReceiptState>
  );
const text = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

describe('the paid respite receipt', () => {
  it('is issued only after the payment and the care', async () => {
    const world = makeWorld({ version: { services: [service('r', 'Respite care', 0, true)] } });
    await world.step(BEFORE);
    await world.step(at(CYCLE_1.holdAt, 5));
    expect((await receiptOf(world, at(CYCLE_1.holdAt, 6))).state).not.toBe('ready');
    await world.step(at(CYCLE_1.captureAt, 1));
    expect(await receiptOf(world, at(CYCLE_1.captureAt, 2))).toEqual({
      state: 'pending',
      reason: 'not_delivered'
    });
    expect((await receiptOf(world, AFTER)).state).toBe('ready');
  });

  it('$80 of respite: $80 care + $2 booking fee, with the tax on the fee', async () => {
    const world = await captured([service('r', 'Respite care', 0, true)]);
    const result = await receiptOf(world, AFTER);
    if (result.state !== 'ready') throw new Error(result.state);
    const { receipt } = result;
    expect(receipt).toMatchObject({
      careCents: 8000,
      feeCents: 200,
      taxCents: 26,
      totalCents: 8226,
      chargedCents: 8226,
      refunds: [],
      payerName: 'Fam Ily',
      helperName: 'Sam Taylor'
    });
    expect(receipt.lines).toEqual([
      expect.objectContaining({ kind: 'visit', minutes: 120, rateCents: 4000, careCents: 8000 })
    ]);
    // The same payment always has the same number.
    const again = await receiptOf(world, at(AFTER, 600));
    expect(again.state === 'ready' && again.receipt.number).toBe(receipt.number);
  });

  it('itemises every visit of a mixed period', async () => {
    const world = await captured([
      service('r', 'Respite care', 0, true),
      service('c', 'Childcare', 2, false)
    ]);
    const result = await receiptOf(world, AFTER);
    if (result.state !== 'ready') throw new Error(result.state);
    expect(result.receipt.lines.map((l) => [l.serviceName, l.feeCents])).toEqual([
      ['Respite care', 200],
      ['Childcare', 400]
    ]);
    expect(result.receipt.totalCents).toBe(result.receipt.chargedCents);
  });

  it('is nobody else’s, and only for respite', async () => {
    const world = await captured([service('r', 'Respite care', 0, true)]);
    expect(await receiptOf(world, AFTER, 'helper-1')).toEqual({ state: 'none' });
    const standard = await captured([service('c', 'Childcare', 0, false)]);
    expect(await receiptOf(standard, AFTER)).toEqual({ state: 'none' });
  });

  it('prints in both languages, with the child’s name only when given and no private notes', async () => {
    const world = await captured([service('r', 'Respite care', 0, true)]);
    const result = await receiptOf(world, AFTER);
    if (result.state !== 'ready') throw new Error(result.state);
    const en = text(careReceiptPdf(result.receipt, { locale: 'en', childName: null }));
    expect(en).toContain('Amount paid: $82.26');
    expect(en).toContain('Family booking fee: $2.00');
    expect(en).not.toContain('Supported child');
    expect(en).not.toContain('trains');
    expect(en).not.toMatch(/autism|ADHD|72\.00/i);
    const named = text(careReceiptPdf(result.receipt, { locale: 'en', childName: 'Robin' }));
    expect(named).toContain('Supported child: Robin');
    expect(text(careReceiptPdf(result.receipt, { locale: 'fr', childName: null }))).toContain(
      'Montant pay'
    );
  });
});

describe('a late cancellation', () => {
  const money = (care: number, fee: number, compensation: number, worked: number): SessionMoney =>
    ({
      outcome: 'family_late',
      held: false,
      familyRefund: { careCents: care, careTaxLines: [], feeCents: fee, feeTaxLines: [], totalCents: care + fee },
      familyNetCents: 8200 - care - fee,
      helperOwed: { workedCents: worked, compensationCents: compensation, totalCents: worked + compensation }
    }) as unknown as SessionMoney;
  const charge = {
    basis: 'session',
    careCents: 8000,
    careTaxCents: 0,
    careTaxLines: [],
    familyFeeCents: 200,
    familyFeeTaxCents: 0,
    familyFeeTaxLines: [],
    familyTotalCents: 8200
  } as unknown as SessionCharge;
  const session = {
    id: 's',
    serviceName: 'Respite care',
    serviceType: 'respite',
    rateCents: 4000,
    elapsedMinutes: 120,
    date: '2026-11-02',
    startMinutes: 600,
    endMinutes: 720
  } as unknown as SessionRecord;

  it('is a cancellation charge, never hours of care', () => {
    expect(careReceiptLine(charge, session, money(4000, 200, 4000, 0))).toMatchObject({
      kind: 'cancellation',
      minutes: null,
      rateCents: null,
      careCents: 4000,
      feeCents: 0,
      totalCents: 4000
    });
  });
  it('a full refund leaves no line', () => {
    expect(careReceiptLine(charge, session, money(8000, 200, 0, 0))).toBeNull();
  });
});

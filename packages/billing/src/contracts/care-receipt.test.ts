import { describe, expect, it } from 'bun:test';
import type { ContractServiceItem, SessionCharge, SessionRecord } from '@repo/db';
import { Effect } from 'effect';
import {
  careReceiptLine,
  careReceiptPaymentIds,
  careReceiptPdf,
  findCareReceipt,
  type CareReceipt,
  type CareReceiptState
} from './care-receipt';
import { CARD_DISPUTE_LOST_FLAG, CARD_DISPUTE_OPEN_FLAG } from './money';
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

describe('which payments have a receipt (the billing page link)', () => {
  const respiteWorld = () => captured([service('r', 'Respite care', 0, true)]);
  const patch = (world: ReturnType<typeof makeWorld>, change: Record<string, unknown>) => {
    const row = [...world.payments.values()][0]!;
    world.payments.set(row.id, { ...row, ...change } as typeof row);
    return row.id;
  };
  const linked = (world: ReturnType<typeof makeWorld>, now: Date, viewer = 'family-1') =>
    world.run(
      careReceiptPaymentIds([...world.payments.values()], viewer, now).pipe(
        Effect.provide(world.layer)
      ) as Effect.Effect<Set<string>>
    );

  it('links a ready receipt and one still to come, for the payer only', async () => {
    const world = await respiteWorld();
    const id = [...world.payments.values()][0]!.id;
    expect([...(await linked(world, AFTER))]).toEqual([id]);
    expect([...(await linked(world, at(CYCLE_1.captureAt, 2)))]).toEqual([id]);
    expect((await linked(world, AFTER, 'helper-1')).size).toBe(0);
    const standard = await captured([service('c', 'Childcare', 0, false)]);
    expect((await linked(standard, AFTER)).size).toBe(0);
  });

  it('has no receipt, and no link, once the money went back or never arrived', async () => {
    for (const change of [
      { status: 'refunded' },
      { status: 'failed' },
      { lastError: CARD_DISPUTE_LOST_FLAG }
    ]) {
      const world = await respiteWorld();
      patch(world, change);
      expect(await receiptOf(world, AFTER)).toEqual({ state: 'none' });
      expect((await linked(world, AFTER)).size).toBe(0);
    }
  });

  it('keeps the link while a card dispute is open: the page says it is under review', async () => {
    const world = await respiteWorld();
    const id = patch(world, { lastError: CARD_DISPUTE_OPEN_FLAG });
    expect(await receiptOf(world, AFTER)).toEqual({ state: 'pending', reason: 'under_review' });
    expect([...(await linked(world, AFTER))]).toEqual([id]);
  });
});

describe('the payment date and the French PDF', () => {
  const receiptAt = async (capturedAt: Date) => {
    const world = await captured([service('r', 'Respite care', 0, true)]);
    const row = [...world.payments.values()][0]!;
    world.payments.set(row.id, { ...row, capturedAt });
    const result = await receiptOf(world, AFTER);
    if (result.state !== 'ready') throw new Error(result.state);
    return result.receipt;
  };

  it('is the day in the contract’s time zone, the same on the page and the PDF', async () => {
    // 02:30 UTC on the 3rd is still the evening of the 2nd in Toronto.
    const receipt = await receiptAt(new Date('2026-11-03T02:30:00.000Z'));
    expect(receipt.paidOn).toBe('2026-11-02');
    expect(text(careReceiptPdf(receipt, { locale: 'en', childName: null }))).toContain(
      'Payment date: November 2, 2026'
    );
    expect(text(careReceiptPdf(receipt, { locale: 'fr', childName: null }))).toContain(
      'Date du paiement: 2 novembre 2026'
    );
  });

  it('translates the tax names and refund statuses in French', async () => {
    const base = await receiptAt(new Date('2026-11-03T15:00:00.000Z'));
    const receipt: CareReceipt = {
      ...base,
      taxLines: [
        { label: 'HST (ON) 13%', taxCents: 26, registrationNumber: null },
        { label: 'QST (QC) 9.975%', taxCents: 20, registrationNumber: null }
      ],
      refunds: [
        { number: 'CN-1', status: 'succeeded', totalCents: 100, date: '2026-11-05T00:00:00.000Z' },
        { number: 'CN-2', status: 'pending', totalCents: 100, date: '2026-11-05T00:00:00.000Z' }
      ]
    };
    const fr = text(careReceiptPdf(receipt, { locale: 'fr', childName: null }));
    // (The PDF escapes brackets.)
    expect(fr).toContain('TVH \\(ON\\) 13 %');
    expect(fr).toContain('TVQ \\(QC\\) 9,975 %');
    expect(fr).not.toMatch(/HST|QST|succeeded|pending|Page 1 of/);
    expect(fr).toContain('en cours');
    expect(fr).toContain('Page 1 de 1');
    const en = text(careReceiptPdf(receipt, { locale: 'en', childName: null }));
    expect(en).toContain('HST \\(ON\\) 13%');
    expect(en).toContain('issued');
    expect(en).toContain('Page 1 of 1');
    expect(en).not.toContain('succeeded');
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

import { describe, expect, it } from 'bun:test';
import { attachToLiveVerdict, countingOutcome, type CheckOrderCompletionInput } from './check-order-repo';
import type { SafetyVerification } from './safety-verification-repo';

// A completed Credibled order meeting a verdict that already holds the live
// slot (an admin attested the criminal record check while it was open).

const criminal = 'request_enhanced_criminal_record_check';
const firstAid = 'request_credential_verification';
const international = 'request_international_criminal_record_check';
const waivedAt = new Date('2026-12-01T00:00:00.000Z');

const item = (value: string, notApplicableAt: Date | null = null) => ({
  credibledCheckTypeValue: value,
  notApplicableAt
});
const check = (value: string, outcome: 'cleared' | 'not_cleared' | 'inconclusive') => ({
  value,
  status: null,
  score: null,
  outcome
});

const completion = (
  outcome: 'cleared' | 'not_cleared' | 'inconclusive',
  checks: Array<ReturnType<typeof check>>,
  dates: { issuedOn: string | null; expiresOn: string | null } = {
    issuedOn: '2026-12-06',
    expiresOn: '2027-12-06'
  }
): CheckOrderCompletionInput => ({
  completedAt: new Date('2026-12-06T00:00:00.000Z'),
  result: { outcome, score: null, checks },
  verification: {
    consentAt: new Date('2026-11-01T00:00:00.000Z'),
    consentPolicyVersion: 'v3',
    ...dates
  }
});

const attested = (overrides: Partial<SafetyVerification> = {}) =>
  ({
    id: 'sv-1',
    status: 'verified',
    route: 'admin_attested',
    checkOrderId: 'order-1',
    consentAt: null,
    consentPolicyVersion: null,
    issuedOn: null,
    expiresOn: '2027-10-06',
    ...overrides
  }) as SafetyVerification;

describe('countingOutcome', () => {
  it('keeps the overall outcome when there is no per-check breakdown', () => {
    expect(countingOutcome({ outcome: 'not_cleared', checks: [] }, [item(firstAid, waivedAt)])).toBe(
      'not_cleared'
    );
  });

  it('ignores the findings of a check marked not applicable', () => {
    const result = {
      outcome: 'not_cleared' as const,
      checks: [check(criminal, 'cleared'), check(firstAid, 'not_cleared')]
    };
    expect(countingOutcome(result, [item(criminal), item(firstAid, waivedAt)])).toBe('cleared');
  });

  it('takes the worst finding among the checks that still count', () => {
    const result = {
      outcome: 'not_cleared' as const,
      checks: [check(criminal, 'inconclusive'), check(firstAid, 'not_cleared')]
    };
    expect(countingOutcome(result, [item(criminal), item(firstAid)])).toBe('not_cleared');
    expect(countingOutcome(result, [item(criminal), item(firstAid, waivedAt)])).toBe('inconclusive');
  });

  it('holds nothing against the applicant when every reported check was waived', () => {
    const result = { outcome: 'not_cleared' as const, checks: [check(firstAid, 'not_cleared')] };
    expect(countingOutcome(result, [item(firstAid, waivedAt)])).toBe('cleared');
  });
});

describe('attachToLiveVerdict', () => {
  it('sends the verdict back to review on a result that is not clean', () => {
    const update = attachToLiveVerdict(
      attested(),
      'order-1',
      completion('not_cleared', [check(criminal, 'not_cleared')]),
      [item(criminal)]
    );
    expect(update.status).toBe('review_required');
  });

  it('leaves the verdict alone when only a waived check came back adverse', () => {
    const update = attachToLiveVerdict(
      attested(),
      'order-1',
      completion('not_cleared', [check(firstAid, 'not_cleared')]),
      [item(firstAid, waivedAt)]
    );
    expect(update.status).toBeUndefined();
  });

  it("records Credibled's consent where the verdict has none, and never overwrites one", () => {
    const fresh = attachToLiveVerdict(attested(), 'order-1', completion('cleared', []), [
      item(firstAid)
    ]);
    expect(fresh.consentAt).toEqual(new Date('2026-11-01T00:00:00.000Z'));
    expect(fresh.consentPolicyVersion).toBe('v3');

    const kept = attachToLiveVerdict(
      attested({ consentAt: new Date('2026-10-01T00:00:00.000Z'), consentPolicyVersion: 'v2' }),
      'order-1',
      completion('cleared', []),
      [item(firstAid)]
    );
    expect(kept.consentAt).toBeUndefined();
    expect(kept.consentPolicyVersion).toBeUndefined();
  });

  it('takes the dates of a clean criminal record check that runs later', () => {
    const update = attachToLiveVerdict(
      attested(),
      'order-1',
      completion('cleared', [check(criminal, 'cleared')]),
      [item(criminal)]
    );
    expect(update.issuedOn).toBe('2026-12-06');
    expect(update.expiresOn).toBe('2027-12-06');
  });

  it("never moves an uploaded Vulnerable Sector Check's expiry", () => {
    const update = attachToLiveVerdict(
      attested({ route: 'uploaded_document' }),
      'order-1',
      completion('cleared', [check(criminal, 'cleared')]),
      [item(criminal)]
    );
    expect(update.issuedOn).toBeUndefined();
    expect(update.expiresOn).toBeUndefined();
  });

  it('keeps the dates when the clean result covers optional checks only', () => {
    const update = attachToLiveVerdict(
      attested(),
      'order-1',
      completion('cleared', [check(firstAid, 'cleared')]),
      [item(firstAid)]
    );
    expect(update.expiresOn).toBeUndefined();
  });

  it('keeps the dates when only the international check came back clean', () => {
    const update = attachToLiveVerdict(
      attested(),
      'order-1',
      completion('cleared', [check(international, 'cleared')]),
      [item(international)]
    );
    expect(update.issuedOn).toBeUndefined();
    expect(update.expiresOn).toBeUndefined();
  });

  it('keeps the dates when the criminal record check was waived or ends sooner', () => {
    const waived = attachToLiveVerdict(
      attested(),
      'order-1',
      completion('cleared', [check(criminal, 'cleared')]),
      [item(criminal, waivedAt)]
    );
    expect(waived.expiresOn).toBeUndefined();

    const sooner = attachToLiveVerdict(
      attested({ expiresOn: '2028-01-01' }),
      'order-1',
      completion('cleared', [check(criminal, 'cleared')]),
      [item(criminal)]
    );
    expect(sooner.expiresOn).toBeUndefined();
  });

  it('attaches the order only when the verdict has none', () => {
    const none = attachToLiveVerdict(attested({ checkOrderId: null }), 'order-2', completion('cleared', []), []);
    expect(none.checkOrderId).toBe('order-2');
    const kept = attachToLiveVerdict(attested(), 'order-2', completion('cleared', []), []);
    expect(kept.checkOrderId).toBe('order-1');
  });
});

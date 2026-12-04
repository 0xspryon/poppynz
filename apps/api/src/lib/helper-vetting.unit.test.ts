import { dummyVouch, type VouchWithVoucher } from '@repo/db';
import { describe, expect, it } from 'vitest';
import { helperVetting, helperVettingFrom, vouchRuleMet } from './helper-vetting';

const NOW = new Date('2026-12-03T12:00:00.000Z');

const vouch = (
  voucherUserId: string,
  voucherRole: 'family' | 'service-provider',
  overrides: Partial<VouchWithVoucher> = {},
  standing: Partial<VouchWithVoucher['voucher']> = {}
): VouchWithVoucher => ({
  ...dummyVouch,
  id: `vouch-${voucherUserId}-${Math.random()}`,
  voucherUserId,
  voucherRole,
  status: 'accepted',
  ...overrides,
  voucher: {
    name: 'Voucher',
    email: `${voucherUserId}@example.com`,
    firstName: null,
    lastName: null,
    banned: false,
    banExpires: null,
    emailVerified: true,
    hasLiveApproval: true,
    ...standing
  }
});

const interview = { createdAt: new Date('2026-12-01T15:00:00.000Z') };

describe('vouchRuleMet', () => {
  it.each([
    [0, 0, false],
    [1, 0, false],
    [5, 0, false],
    [0, 1, false],
    [1, 1, true],
    [0, 2, true],
    [3, 4, true]
  ])('%i families and %i helpers -> %s', (countingFamilies, countingHelpers, expected) => {
    expect(vouchRuleMet({ countingFamilies, countingHelpers })).toBe(expected);
  });
});

describe('helperVetting', () => {
  it('is vetted by vouches alone', () => {
    expect(helperVetting({ countingFamilies: 1, countingHelpers: 1 }, null)).toEqual({
      vouchedByFamilies: 1,
      vouchedByHelpers: 1,
      metOnCall: false,
      metOnCallAt: null,
      satisfied: true,
      via: 'vouches'
    });
  });

  it('lets the onboarding call stand in for missing vouches', () => {
    expect(helperVetting({ countingFamilies: 0, countingHelpers: 0 }, interview)).toMatchObject({
      metOnCall: true,
      metOnCallAt: '2026-12-01T15:00:00.000Z',
      satisfied: true,
      via: 'interview'
    });
  });

  it('reports the interview when both apply', () => {
    expect(helperVetting({ countingFamilies: 0, countingHelpers: 2 }, interview).via).toBe(
      'interview'
    );
  });

  it('is not vetted with too few vouches and no call', () => {
    expect(helperVetting({ countingFamilies: 2, countingHelpers: 0 }, null)).toMatchObject({
      satisfied: false,
      via: null
    });
  });
});

describe('helperVettingFrom', () => {
  it('counts a family and a helper voucher by the role they held when asked', () => {
    const result = helperVettingFrom(
      [vouch('fam-1', 'family'), vouch('help-1', 'service-provider')],
      null,
      NOW
    );
    expect(result).toMatchObject({ vouchedByFamilies: 1, vouchedByHelpers: 1, satisfied: true });
  });

  it('never counts one helper twice', () => {
    const result = helperVettingFrom(
      [vouch('help-1', 'service-provider'), vouch('help-1', 'service-provider')],
      null,
      NOW
    );
    expect(result).toMatchObject({ vouchedByHelpers: 1, satisfied: false });
  });

  it('ignores pending vouches and vouchers who lost their standing', () => {
    const result = helperVettingFrom(
      [
        vouch('help-1', 'service-provider', { status: 'pending' }),
        vouch('help-2', 'service-provider', {}, { hasLiveApproval: false }),
        vouch('help-3', 'service-provider', {}, { banned: true }),
        vouch('help-4', 'service-provider', { status: 'flagged' })
      ],
      null,
      NOW
    );
    expect(result).toMatchObject({ vouchedByHelpers: 0, satisfied: false });
  });
});

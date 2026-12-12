import { describe, expect, it } from 'bun:test';
import { ConfigProvider, Effect, Either } from 'effect';
// The landing site reads the fees at build time with its own dependency-free
// reader (its image holds nothing but apps/landing); this keeps the two equal.
import {
  LANDING_POLICY_DEFAULTS,
  LANDING_POLICY_VARIABLES
} from '../../../apps/landing/src/lib/policy-env';
import { contractBillingConfig, programRulesConfig } from './index';

const read = <A>(config: Effect.Effect<A, unknown>, env: Record<string, string>) =>
  Effect.runSync(
    Effect.either(
      config.pipe(Effect.withConfigProvider(ConfigProvider.fromMap(new Map(Object.entries(env)))))
    )
  );

describe('program rule settings', () => {
  it('defaults to the rules as set (what production runs)', () => {
    expect(read(programRulesConfig, {})).toEqual(
      Either.right({
        majordomoMinPaidHours: 100,
        majordomoMinTenureDays: 90,
        ratingOpenDays: 30,
        pointsSettleDays: 7,
        giftDeliveryHour: 8,
        // Submissions per minute, site-wide.
        daycareWaitlistCap: 15,
        giftPledgeCap: 15
      })
    );
  });

  it('lets staging shorten the waits and raise the caps', () => {
    expect(
      read(programRulesConfig, {
        MAJORDOMO_MIN_PAID_HOURS: '1',
        MAJORDOMO_MIN_TENURE_DAYS: '0',
        RATING_OPEN_DAYS: '2',
        POINTS_SETTLE_DAYS: '0',
        GIFT_DELIVERY_HOUR: '0',
        DAYCARE_WAITLIST_CAP: '500',
        GIFT_PLEDGE_CAP: '500'
      })
    ).toEqual(
      Either.right({
        majordomoMinPaidHours: 1,
        majordomoMinTenureDays: 0,
        ratingOpenDays: 2,
        pointsSettleDays: 0,
        giftDeliveryHour: 0,
        daycareWaitlistCap: 500,
        giftPledgeCap: 500
      })
    );
  });

  it('refuses a malformed value instead of defaulting', () => {
    expect(Either.isLeft(read(programRulesConfig, { GIFT_DELIVERY_HOUR: '24' }))).toBe(true);
    expect(Either.isLeft(read(programRulesConfig, { POINTS_SETTLE_DAYS: 'soon' }))).toBe(true);
    expect(Either.isLeft(read(programRulesConfig, { DAYCARE_WAITLIST_CAP: '0' }))).toBe(true);
  });
});

describe('the fees the landing site prints', () => {
  it('have the same defaults as the fees the api charges', () => {
    const api = Either.getOrThrow(read(contractBillingConfig, {}));
    expect({
      familyFeeBps: api.familyCommissionBps,
      helperFeeBps: api.providerCommissionBps,
      majordomoFeeBps: api.majordomoCommissionBps,
      respiteFamilyFeeBps: api.respiteFamilyCommissionBps
    }).toEqual({
      familyFeeBps: LANDING_POLICY_DEFAULTS.familyFeeBps,
      helperFeeBps: LANDING_POLICY_DEFAULTS.helperFeeBps,
      majordomoFeeBps: LANDING_POLICY_DEFAULTS.majordomoFeeBps,
      respiteFamilyFeeBps: LANDING_POLICY_DEFAULTS.respiteFamilyFeeBps
    });
  });

  it('are read from the variables the api reads', () => {
    const api = Either.getOrThrow(
      read(contractBillingConfig, {
        [LANDING_POLICY_VARIABLES.familyFeeBps]: '610',
        [LANDING_POLICY_VARIABLES.helperFeeBps]: '1620',
        [LANDING_POLICY_VARIABLES.majordomoFeeBps]: '1130',
        [LANDING_POLICY_VARIABLES.respiteFamilyFeeBps]: '240'
      })
    );
    expect([
      api.familyCommissionBps,
      api.providerCommissionBps,
      api.majordomoCommissionBps,
      api.respiteFamilyCommissionBps
    ]).toEqual([610, 1620, 1130, 240]);
  });
});

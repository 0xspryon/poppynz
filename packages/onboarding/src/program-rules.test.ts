import { describe, expect, it } from 'bun:test';
import { programRulesConfig } from '@repo/env';
import { ConfigProvider, Effect } from 'effect';
import { POINTS_SETTLE_DAYS } from '../../points/src/index';
import {
  DEFAULT_MAJORDOMO_RULES,
  MAJORDOMO_MIN_PAID_MINUTES,
  MAJORDOMO_MIN_TENURE_DAYS,
  RATING_OPEN_DAYS
} from './majordomo';
import { majordomoRules } from './majordomo-facts';

const withEnv = (env: Record<string, string>) =>
  Effect.withConfigProvider(ConfigProvider.fromMap(new Map(Object.entries(env))));

// The rules are written once, as constants beside the logic; the settings in
// @repo/env only let an environment override them. Their defaults must be
// the constants.
describe('program rule defaults', () => {
  it('are the constants the rules are written with', () => {
    const rules = Effect.runSync(programRulesConfig.pipe(withEnv({})));
    expect(rules.majordomoMinPaidHours * 60).toBe(MAJORDOMO_MIN_PAID_MINUTES);
    expect(rules.majordomoMinTenureDays).toBe(MAJORDOMO_MIN_TENURE_DAYS);
    expect(rules.ratingOpenDays).toBe(RATING_OPEN_DAYS);
    expect(rules.pointsSettleDays).toBe(POINTS_SETTLE_DAYS);
  });

  it('give the Majordomo rules their defaults, and staging its overrides', () => {
    expect(Effect.runSync(majordomoRules.pipe(withEnv({})))).toEqual(DEFAULT_MAJORDOMO_RULES);
    expect(
      Effect.runSync(
        majordomoRules.pipe(
          withEnv({ MAJORDOMO_MIN_PAID_HOURS: '2', MAJORDOMO_MIN_TENURE_DAYS: '0' })
        )
      )
    ).toEqual({ minPaidMinutes: 120, minTenureDays: 0 });
  });
});

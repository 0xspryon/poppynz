import { describe, expect, it } from 'bun:test';
import {
  fastTrackBlocker,
  isMajordomoEligible,
  majordomoChecks,
  majordomoPauseReason,
  summariseRatings,
  type MajordomoFacts
} from './majordomo';

const now = new Date('2026-12-11T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
const ups = (count: number, compliments: Array<string> = []) =>
  Array.from({ length: count }, () => ({ thumbs: 'up', compliments }));
const downs = (count: number) => Array.from({ length: count }, () => ({ thumbs: 'down', compliments: [] }));

const facts = (overrides: Partial<MajordomoFacts> = {}): MajordomoFacts => ({
  signedUpAt: daysAgo(120),
  approved: true,
  safetyVerified: true,
  paidMinutes: 100 * 60,
  agreementsWithCare: 3,
  hasCredential: true,
  metOnCall: true,
  ratings: summariseRatings([...ups(19), ...downs(1)]),
  recentNoShows: 0,
  lastCareAt: daysAgo(3),
  fastTracked: false,
  ...overrides
});

describe('the clean-record check', () => {
  const record = (overrides: Partial<MajordomoFacts>) =>
    majordomoChecks(facts(overrides), now).find((check) => check.key === 'record')?.met;

  it('is met with completed care and no no-show', () => {
    expect(record({})).toBe(true);
  });

  it('is not met by a helper who has never completed a visit', () => {
    expect(record({ lastCareAt: null, paidMinutes: 0, agreementsWithCare: 0 })).toBe(false);
  });

  it('is not met after a no-show', () => {
    expect(record({ recentNoShows: 1 })).toBe(false);
  });
});

describe('environment rules', () => {
  it('measure hours and tenure against what the environment sets', () => {
    const newcomer = facts({ signedUpAt: daysAgo(2), paidMinutes: 90 });
    expect(isMajordomoEligible(newcomer, now)).toBe(false);
    expect(isMajordomoEligible(newcomer, now, { minPaidMinutes: 60, minTenureDays: 1 })).toBe(true);
  });
});

describe('summariseRatings (like Uber Eats)', () => {
  it('hides the percentage until there are 10 ratings', () => {
    expect(summariseRatings(ups(9)).percentUp).toBeNull();
    expect(summariseRatings(ups(10)).percentUp).toBe(100);
  });

  it('counts only the most recent 100', () => {
    const summary = summariseRatings([...ups(100), ...downs(50)]);
    expect(summary).toMatchObject({ count: 100, up: 100, percentUp: 100 });
  });

  it('lists compliments from thumbs up, most frequent first', () => {
    const summary = summariseRatings([
      ...ups(3, ['on_time']),
      ...ups(5, ['caring', 'on_time']),
      { thumbs: 'down', compliments: ['tidy'] }
    ]);
    expect(summary.compliments).toEqual([
      { key: 'on_time', count: 8 },
      { key: 'caring', count: 5 }
    ]);
  });
});

describe('Majordomo eligibility', () => {
  it('is eligible when every rule is met', () => {
    expect(isMajordomoEligible(facts(), now)).toBe(true);
  });

  it('names what is missing', () => {
    const checks = majordomoChecks(
      facts({ paidMinutes: 99 * 60, metOnCall: false, signedUpAt: daysAgo(10) }),
      now
    );
    expect(checks.filter((check) => !check.met).map((check) => check.key)).toEqual([
      'hours',
      'call',
      'tenure'
    ]);
  });

  it('needs 90% thumbs up over at least 10 ratings', () => {
    expect(isMajordomoEligible(facts({ ratings: summariseRatings(ups(9)) }), now)).toBe(false);
    expect(
      isMajordomoEligible(facts({ ratings: summariseRatings([...ups(17), ...downs(3)]) }), now)
    ).toBe(false);
  });

  it('lets 200 hugs skip only the tenure wait', () => {
    expect(isMajordomoEligible(facts({ signedUpAt: daysAgo(5), fastTracked: true }), now)).toBe(true);
    expect(
      isMajordomoEligible(
        facts({ signedUpAt: daysAgo(5), fastTracked: true, hasCredential: false }),
        now
      )
    ).toBe(false);
  });

  it('measures 90% on the counts, not on a rounded percent', () => {
    // 60 of 67 is 89.55%: it rounds to 90 but is under the rule.
    const close = summariseRatings([...ups(60), ...downs(7)]);
    expect(close.percentUp).toBe(89);
    expect(isMajordomoEligible(facts({ ratings: close }), now)).toBe(false);
    expect(
      isMajordomoEligible(facts({ ratings: summariseRatings([...ups(9), ...downs(1)]) }), now)
    ).toBe(true);
  });
});

describe('the hug fast track', () => {
  const blocker = (overrides: Partial<MajordomoFacts>) =>
    fastTrackBlocker(majordomoChecks(facts(overrides), now));

  it('opens only when the tenure wait is the one requirement left', () => {
    expect(blocker({ signedUpAt: daysAgo(5) })).toBeNull();
    expect(blocker({ signedUpAt: daysAgo(5), metOnCall: false })).toBe('other_requirements');
    expect(blocker({})).toBe('not_needed');
    expect(blocker({ signedUpAt: daysAgo(5), fastTracked: true })).toBe('not_needed');
  });
});

describe('Majordomo standing (pause and resume)', () => {
  it('pauses under 85% on the counts, not on a rounded percent', () => {
    // 57 of 67 is 85.07% (stays); 56 of 66 is 84.85%, which rounds to 85 (pauses).
    expect(
      majordomoPauseReason(facts({ ratings: summariseRatings([...ups(57), ...downs(10)]) }), now)
    ).toBeNull();
    expect(
      majordomoPauseReason(facts({ ratings: summariseRatings([...ups(56), ...downs(10)]) }), now)
    ).toBe('rating');
  });

  it('stays active through small dips but pauses under 85%', () => {
    expect(majordomoPauseReason(facts({ ratings: summariseRatings([...ups(87), ...downs(13)]) }), now)).toBeNull();
    expect(majordomoPauseReason(facts({ ratings: summariseRatings([...ups(84), ...downs(16)]) }), now)).toBe('rating');
  });

  it('pauses on a lapsed check, a no-show or 90 days without care', () => {
    expect(majordomoPauseReason(facts({ safetyVerified: false }), now)).toBe('safety');
    expect(majordomoPauseReason(facts({ recentNoShows: 1 }), now)).toBe('record');
    expect(majordomoPauseReason(facts({ lastCareAt: daysAgo(91) }), now)).toBe('inactive');
  });
});

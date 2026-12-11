import { describe, expect, it } from 'bun:test';
import {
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
});

describe('Majordomo standing (pause and resume)', () => {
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

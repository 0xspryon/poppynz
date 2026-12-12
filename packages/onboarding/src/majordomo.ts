/**
 * Majordomo and session ratings: the rules, in one place and free of I/O
 * (Kay, 2026-12-11). Majordomo is the top helper title, one word, for every
 * helper whatever their gender. Ratings work like Uber Eats.
 */

// ---------------------------------------------------------------- ratings

/** A rating's percentage counts this many most recent ratings. */
export const RATING_WINDOW = 100;
/** The percentage and compliments show once there are this many ratings. */
export const RATING_MIN_TO_SHOW = 10;

/** Compliments a family can pick with a thumbs up (shown on the profile). */
export const RATING_COMPLIMENTS = [
  'on_time',
  'great_with_kids',
  'caring',
  'tidy',
  'clear_communication',
  'above_and_beyond'
] as const;
export type RatingCompliment = (typeof RATING_COMPLIMENTS)[number];

/** Reasons for a thumbs down (seen by the Poppynz team only). */
export const RATING_REASONS = [
  'late',
  'no_show',
  'not_as_agreed',
  'communication',
  'safety_concern',
  'other'
] as const;
export type RatingReason = (typeof RATING_REASONS)[number];

/** A family can rate a session up to this many days after it ends. The
 * default: each environment's value is RATING_OPEN_DAYS (@repo/env). */
export const RATING_OPEN_DAYS = 30;

export type RatingSummary = {
  /** Ratings in the window (at most RATING_WINDOW). */
  count: number;
  up: number;
  /** Whole percent of thumbs up, rounded down so it never shows a threshold
   * as reached before it is; null until RATING_MIN_TO_SHOW ratings. */
  percentUp: number | null;
  /** Compliments in the window, most frequent first. */
  compliments: Array<{ key: string; count: number }>;
};

export const summariseRatings = (
  recent: ReadonlyArray<{ thumbs: string; compliments: ReadonlyArray<string> }>
): RatingSummary => {
  const window = recent.slice(0, RATING_WINDOW);
  const up = window.filter((rating) => rating.thumbs === 'up').length;
  const counts = new Map<string, number>();
  for (const rating of window) {
    if (rating.thumbs !== 'up') continue;
    for (const key of rating.compliments) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return {
    count: window.length,
    up,
    percentUp:
      window.length >= RATING_MIN_TO_SHOW ? Math.floor((up * 100) / window.length) : null,
    compliments: [...counts.entries()]
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
  };
};

/** Whether the thumbs up reach `percent`, once there are enough ratings to
 * count. On the exact counts: a rounded 89.5% must not pass a 90% rule. */
export const reachesPercentUp = (ratings: RatingSummary, percent: number) =>
  ratings.count >= RATING_MIN_TO_SHOW && ratings.up * 100 >= percent * ratings.count;

// -------------------------------------------------------------- Majordomo

// The paid-hours and tenure numbers are the defaults: each environment's
// values come from programRulesConfig (@repo/env), so staging can shorten
// them. Pass them to the checks as MajordomoRules.
export const MAJORDOMO_MIN_PAID_MINUTES = 100 * 60;
export const MAJORDOMO_MIN_AGREEMENTS = 3;
export const MAJORDOMO_MIN_TENURE_DAYS = 90;

/** The rules an environment may change (the rest are fixed above). */
export type MajordomoRules = { minPaidMinutes: number; minTenureDays: number };
export const DEFAULT_MAJORDOMO_RULES: MajordomoRules = {
  minPaidMinutes: MAJORDOMO_MIN_PAID_MINUTES,
  minTenureDays: MAJORDOMO_MIN_TENURE_DAYS
};
/** At least this share of thumbs up (over at least RATING_MIN_TO_SHOW). */
export const MAJORDOMO_MIN_PERCENT_UP = 90;
/** An active Majordomo pauses below this. */
export const MAJORDOMO_PAUSE_PERCENT_UP = 85;
/** No helper no-show in this many days. */
export const MAJORDOMO_CLEAN_RECORD_DAYS = 180;
/** An active Majordomo pauses after this many days without paid care. */
export const MAJORDOMO_INACTIVE_DAYS = 90;
/** Hugs that skip the tenure wait (never any other rule). */
export const MAJORDOMO_FAST_TRACK_HUGS = 200;
/** Hugs a helper receives on becoming a Majordomo. */
export const MAJORDOMO_WELCOME_HUGS = 200;

/** What the eligibility check needs to know about one helper. */
export type MajordomoFacts = {
  signedUpAt: Date;
  approved: boolean;
  safetyVerified: boolean;
  paidMinutes: number;
  agreementsWithCare: number;
  hasCredential: boolean;
  metOnCall: boolean;
  ratings: RatingSummary;
  /** Helper no-shows in the last MAJORDOMO_CLEAN_RECORD_DAYS. */
  recentNoShows: number;
  /** End of the helper's most recent completed session, if any. */
  lastCareAt: Date | null;
  fastTracked: boolean;
};

export type MajordomoCheckKey =
  | 'approved'
  | 'safety'
  | 'hours'
  | 'agreements'
  | 'credential'
  | 'call'
  | 'rating'
  | 'record'
  | 'tenure';

export type MajordomoCheck = { key: MajordomoCheckKey; met: boolean };

const DAY_MS = 24 * 60 * 60 * 1000;

/** Every requirement, in the order a helper sees them. */
export const majordomoChecks = (
  facts: MajordomoFacts,
  now: Date,
  rules: MajordomoRules = DEFAULT_MAJORDOMO_RULES
): Array<MajordomoCheck> => [
  { key: 'approved', met: facts.approved },
  { key: 'safety', met: facts.safetyVerified },
  { key: 'hours', met: facts.paidMinutes >= rules.minPaidMinutes },
  { key: 'agreements', met: facts.agreementsWithCare >= MAJORDOMO_MIN_AGREEMENTS },
  { key: 'credential', met: facts.hasCredential },
  { key: 'call', met: facts.metOnCall },
  { key: 'rating', met: reachesPercentUp(facts.ratings, MAJORDOMO_MIN_PERCENT_UP) },
  // A clean record needs a record: a helper who has never completed a visit
  // has no no-shows either, and must not see this one ticked.
  { key: 'record', met: facts.recentNoShows === 0 && facts.lastCareAt !== null },
  {
    key: 'tenure',
    met:
      facts.fastTracked ||
      now.getTime() - facts.signedUpAt.getTime() >= rules.minTenureDays * DAY_MS
  }
];

export const isMajordomoEligible = (
  facts: MajordomoFacts,
  now: Date,
  rules: MajordomoRules = DEFAULT_MAJORDOMO_RULES
) => majordomoChecks(facts, now, rules).every((check) => check.met);

/** Why the hug fast track can't be used now, or null when it can: it skips
 * the tenure wait and nothing else, so it opens only once the wait is the
 * one requirement left (hugs aren't spent on a title still out of reach). */
export type FastTrackBlocker = 'not_needed' | 'other_requirements';

export const fastTrackBlocker = (checks: ReadonlyArray<MajordomoCheck>): FastTrackBlocker | null => {
  const unmet = checks.filter((check) => !check.met).map((check) => check.key);
  if (!unmet.includes('tenure')) return 'not_needed';
  return unmet.length > 1 ? 'other_requirements' : null;
};

/** Why an active Majordomo should pause, or null to stay (or become) active.
 * Looser than eligibility: a Majordomo keeps the title through small dips. */
export type MajordomoPauseReason = 'safety' | 'rating' | 'record' | 'inactive';

export const majordomoPauseReason = (
  facts: MajordomoFacts,
  now: Date
): MajordomoPauseReason | null => {
  if (!facts.approved || !facts.safetyVerified) return 'safety';
  if (facts.recentNoShows > 0) return 'record';
  if (
    facts.ratings.count >= RATING_MIN_TO_SHOW &&
    !reachesPercentUp(facts.ratings, MAJORDOMO_PAUSE_PERCENT_UP)
  ) {
    return 'rating';
  }
  if (
    facts.lastCareAt === null ||
    now.getTime() - facts.lastCareAt.getTime() > MAJORDOMO_INACTIVE_DAYS * DAY_MS
  ) {
    return 'inactive';
  }
  return null;
};

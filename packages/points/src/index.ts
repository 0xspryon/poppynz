/**
 * Poppynz Points: the rules, in one place and free of I/O, so they can be
 * changed without touching the code that applies them.
 *
 * Points have no fixed cash value. They are earned for paid care and for
 * referrals that lead to paid care, and spent on rewards that an admin
 * fulfils. Changing a rule here only affects points earned or rewards
 * requested after the change; points already earned stay in the ledger.
 */

export type PointsRole = 'family' | 'service-provider';

/** Points per paid hour of care, for the family and for the helper. */
export const POINTS_PER_PAID_HOUR = 10;

/** A session earns points only this long after it ends, so a dispute or a
 * refund in that window can still stop it. One that comes later takes the
 * points back (`paid_hours_reversal`). */
export const POINTS_SETTLE_DAYS = 7;

/** Sessions that ended before this date earn nothing. */
export const POINTS_PROGRAM_START = new Date('2026-12-01T00:00:00.000Z');

/** The referrer's bonus once the person they referred has this many paid
 * minutes of care (as a family or as a helper). One level only: nobody earns
 * from the people their referrals refer. */
export const REFERRAL_BONUS_POINTS = 200;
export const REFERRAL_QUALIFYING_MINUTES = 10 * 60;

/** A one-time welcome for someone who joined the daycare waitlist and then
 * made a family or helper account with the same (verified) email. */
export const WAITLIST_SIGNUP_POINTS = 100;

/** For each person someone invited who makes a verified family or helper
 * account (first inviter only). Four sign-ups cover a helper's $10 check
 * credit before their first check. Capped per inviter so made-up accounts
 * can't farm points. */
export const REFERRAL_SIGNUP_POINTS = 75;
export const REFERRAL_SIGNUP_LIMIT = 10;

/** Once a family's or helper's profile is approved, plus a bonus when they
 * submitted it within PROFILE_FAST_DAYS of signing up. Paid on approval, so
 * an empty profile sent in for points earns nothing. */
export const PROFILE_APPROVED_POINTS = 50;
export const PROFILE_FAST_POINTS = 50;
export const PROFILE_FAST_DAYS = 3;

/** Whole points for a paid session's minutes, rounded down. */
export const pointsForMinutes = (minutes: number) =>
  minutes > 0 ? Math.floor((minutes * POINTS_PER_PAID_HOUR) / 60) : 0;

export type PointsRewardKey = 'care-hour' | 'check-fee-credit';

export type PointsReward = {
  key: PointsRewardKey;
  /** Who may request it. */
  roles: ReadonlyArray<PointsRole>;
  /** What it costs. */
  points: number;
};

/**
 * What points can buy. An admin fulfils each request by hand (a discount on
 * the family's next booking, or a credit on the helper's next check order),
 * so a reward never changes anyone's pay: Poppynz covers the cost.
 */
export const POINTS_REWARDS: ReadonlyArray<PointsReward> = [
  { key: 'care-hour', roles: ['family'], points: 500 },
  { key: 'check-fee-credit', roles: ['service-provider'], points: 300 }
];

export const rewardsFor = (role: PointsRole) =>
  POINTS_REWARDS.filter((reward) => reward.roles.includes(role));

/** The reward, if it exists and this role may request it. */
export const findReward = (key: string, role: PointsRole) =>
  rewardsFor(role).find((reward) => reward.key === key) ?? null;

/** How a ledger line came about. */
export type PointsEntryKind =
  | 'paid_hours'
  /** Taken back: the session was later cancelled, reduced, refunded, charged
   * back or decided against. */
  | 'paid_hours_reversal'
  /** Given back: that was undone. */
  | 'paid_hours_restored'
  | 'referral_bonus'
  | 'waitlist_signup'
  | 'referral_signup'
  | 'profile_approved'
  | 'profile_fast'
  | 'majordomo_welcome'
  | 'majordomo_fast_track'
  | 'redemption'
  | 'redemption_refund'
  | 'adjustment';

export type PointsRedemptionStatus = 'requested' | 'fulfilled' | 'cancelled';

/** Largest single admin adjustment, either way. */
export const MAX_ADJUSTMENT_POINTS = 10_000;

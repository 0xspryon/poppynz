import { PointsRepo } from '@repo/db';
import {
  POINTS_PER_PAID_HOUR,
  POINTS_PROGRAM_START,
  POINTS_SETTLE_DAYS,
  REFERRAL_BONUS_POINTS,
  REFERRAL_QUALIFYING_MINUTES,
  WAITLIST_SIGNUP_POINTS
} from '@repo/points';
import { Effect } from 'effect';

const dayMs = 24 * 60 * 60 * 1000;

/**
 * Daily sweep: points for paid sessions that have settled (ended at least
 * POINTS_SETTLE_DAYS ago), then referral bonuses, then waitlist welcomes.
 * Every insert are keyed by
 * what earned them, so re-runs and retries never award anything twice.
 */
export const processPointsAward = (now: Date) =>
  Effect.gen(function* () {
    const repo = yield* PointsRepo;
    const window = {
      endedBy: new Date(now.getTime() - POINTS_SETTLE_DAYS * dayMs),
      programStart: POINTS_PROGRAM_START,
      pointsPerHour: POINTS_PER_PAID_HOUR
    };
    const paidHours = yield* repo.awardPaidHours(window);
    const referralBonuses = yield* repo.awardReferralBonuses({
      ...window,
      bonusPoints: REFERRAL_BONUS_POINTS,
      qualifyingMinutes: REFERRAL_QUALIFYING_MINUTES
    });
    const waitlistSignups = yield* repo.awardWaitlistSignups({
      programStart: POINTS_PROGRAM_START,
      points: WAITLIST_SIGNUP_POINTS
    });
    return { paidHours, referralBonuses, waitlistSignups };
  });

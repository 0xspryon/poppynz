import { PointsRepo } from '@repo/db';
import {
  PROFILE_APPROVED_POINTS,
  PROFILE_FAST_DAYS,
  PROFILE_FAST_POINTS,
  POINTS_PER_PAID_HOUR,
  POINTS_PROGRAM_START,
  POINTS_SETTLE_DAYS,
  REFERRAL_BONUS_POINTS,
  REFERRAL_QUALIFYING_MINUTES,
  REFERRAL_SIGNUP_LIMIT,
  REFERRAL_SIGNUP_POINTS,
  WAITLIST_SIGNUP_POINTS
} from '@repo/points';
import { Effect } from 'effect';

const dayMs = 24 * 60 * 60 * 1000;

/**
 * Daily sweep: points for paid sessions that have settled (ended at least
 * `settleDays` ago: POINTS_SETTLE_DAYS unless the environment says otherwise), then referral bonuses, waitlist welcomes, invited
 * sign-ups and approved profiles. Every insert is keyed by
 * what earned them, so re-runs and retries never award anything twice.
 */
export const processPointsAward = (now: Date, settleDays = POINTS_SETTLE_DAYS) =>
  Effect.gen(function* () {
    const repo = yield* PointsRepo;
    const window = {
      endedBy: new Date(now.getTime() - settleDays * dayMs),
      programStart: POINTS_PROGRAM_START,
      pointsPerHour: POINTS_PER_PAID_HOUR
    };
    const paidHours = yield* repo.awardPaidHours(window);
    // After awarding: sessions already awarded whose paid time has changed
    // since (cancelled, reduced, refunded, charged back, decided against).
    const paidHoursCorrections = yield* repo.correctPaidHours();
    const referralBonuses = yield* repo.awardReferralBonuses({
      ...window,
      bonusPoints: REFERRAL_BONUS_POINTS,
      qualifyingMinutes: REFERRAL_QUALIFYING_MINUTES
    });
    const waitlistSignups = yield* repo.awardWaitlistSignups({
      programStart: POINTS_PROGRAM_START,
      points: WAITLIST_SIGNUP_POINTS
    });
    const referralSignups = yield* repo.awardReferralSignups({
      programStart: POINTS_PROGRAM_START,
      points: REFERRAL_SIGNUP_POINTS,
      limitPerInviter: REFERRAL_SIGNUP_LIMIT
    });
    const profileApprovals = yield* repo.awardProfileApprovals({
      programStart: POINTS_PROGRAM_START,
      points: PROFILE_APPROVED_POINTS,
      fastPoints: PROFILE_FAST_POINTS,
      fastDays: PROFILE_FAST_DAYS
    });
    return {
      paidHours,
      paidHoursCorrections,
      referralBonuses,
      waitlistSignups,
      referralSignups,
      profileApprovals
    };
  });

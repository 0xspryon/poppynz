/**
 * Loads what the Majordomo rules need (shared by the API and the nightly
 * standing sweep in the worker).
 */
import { ApprovalRepo, MajordomoRepo, RatingRepo, SafetyVerificationRepo } from '@repo/db';
import { programRules } from '@repo/env';
import { Effect } from 'effect';
import {
  MAJORDOMO_CLEAN_RECORD_DAYS,
  RATING_WINDOW,
  summariseRatings,
  type MajordomoFacts,
  type MajordomoRules,
  type RatingSummary
} from './majordomo';
import { hasVerifiedVulnerableSectorCheck, isVerified, toDateOnly } from './safety-verification';

/** This environment's Majordomo rules (staging may shorten the waits). */
export const majordomoRules = programRules.pipe(
  Effect.map(
    (rules): MajordomoRules => ({
      minPaidMinutes: rules.majordomoMinPaidHours * 60,
      minTenureDays: rules.majordomoMinTenureDays
    })
  )
);

/** A helper's rating summary over their most recent ratings. */
export const loadRatingSummary = (helperUserId: string) =>
  RatingRepo.pipe(
    Effect.flatMap((repo) => repo.recentForHelper(helperUserId, RATING_WINDOW)),
    Effect.map((recent): RatingSummary => summariseRatings(recent))
  );

/** Everything the Majordomo rules need about one helper; null if unknown. */
export const loadMajordomoFacts = (userId: string, now: Date = new Date()) =>
  Effect.gen(function* () {
    const repo = yield* MajordomoRepo;
    const db = yield* repo.facts(userId, MAJORDOMO_CLEAN_RECORD_DAYS);
    if (!db) return null;
    const approved = yield* ApprovalRepo.pipe(
      Effect.flatMap((approvals) => approvals.findCurrentByUserId(userId)),
      Effect.as(true),
      Effect.catchTag('DBNotFoundError', () => Effect.succeed(false))
    );
    const verdict = yield* SafetyVerificationRepo.pipe(
      Effect.flatMap((verdicts) => verdicts.findLive(userId, 'service-provider'))
    );
    const today = toDateOnly(now);
    const facts: MajordomoFacts = {
      signedUpAt: db.signedUpAt,
      approved,
      safetyVerified: isVerified(verdict, today),
      paidMinutes: db.paidMinutes,
      agreementsWithCare: db.agreementsWithCare,
      hasCredential: db.hasDocumentCredential || hasVerifiedVulnerableSectorCheck(verdict, today),
      metOnCall: db.metOnCall,
      ratings: yield* loadRatingSummary(userId),
      recentNoShows: db.recentNoShows,
      lastCareAt: db.lastCareAt,
      fastTracked: db.fastTracked
    };
    return facts;
  });

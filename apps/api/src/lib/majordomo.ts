/**
 * Majordomo facts and the helper's commission (Kay, 2026-12-11). The rules
 * themselves live in @repo/onboarding/majordomo; this gathers what they need
 * from the database, the approval and the safety verdict.
 */
import { MajordomoRepo, RatingRepo } from '@repo/db';
import { contractBillingPolicy } from '@repo/billing';
import { respiteCommissionBps, type ContractFeeRates } from '@repo/billing/pricing';
import { RATING_WINDOW, summariseRatings } from '@repo/onboarding/majordomo';
import { Effect, Option } from 'effect';

export * from '@repo/onboarding/majordomo';
export {
  loadMajordomoFacts,
  loadRatingSummary,
  majordomoRules
} from '@repo/onboarding/majordomo-facts';

/** Whether the helper is an active Majordomo right now. Read as "no" where
 * no Majordomo store is provided (programs and tests that predate it). */
export const isActiveMajordomo = (userId: string) =>
  Effect.serviceOption(MajordomoRepo).pipe(
    Effect.flatMap((repo) =>
      Option.isNone(repo)
        ? Effect.succeed(false)
        : repo.value.find(userId).pipe(Effect.map((row) => row?.status === 'active'))
    )
  );

/**
 * The commission a contract with this helper is frozen at: the Majordomo
 * rate while they are an active Majordomo, else the standard one.
 */
export const providerCommissionBpsFor = (helperUserId: string) =>
  Effect.gen(function* () {
    const policy = yield* contractBillingPolicy;
    const active = yield* isActiveMajordomo(helperUserId);
    return active ? policy.majordomoCommissionBps : policy.providerCommissionBps;
  });

/** Every rate a contract accepted now with this helper would be frozen at:
 * standard and respite care, for the family and the helper. `signedBps` is
 * the helper's commission the family's signed agreement states: once there
 * is one it stands, whatever the helper's Majordomo title is today. */
export const contractFeeRatesFor = (helperUserId: string, signedBps: number | null = null) =>
  Effect.gen(function* () {
    const policy = yield* contractBillingPolicy;
    const providerCommissionBps = signedBps ?? (yield* providerCommissionBpsFor(helperUserId));
    return {
      familyFeeBps: policy.familyCommissionBps,
      providerCommissionBps,
      respiteFamilyFeeBps: policy.respiteFamilyCommissionBps,
      respiteProviderCommissionBps: respiteCommissionBps(
        policy.respiteProviderCommissionBps,
        providerCommissionBps
      )
    } satisfies ContractFeeRates;
  });

/** What families see about a helper's standing: the Majordomo badge, the
 * rating (percentage only once there are enough ratings, top compliments)
 * and lifetime hugs. Neutral defaults where the stores aren't provided. */
export const loadPublicStanding = (helperUserId: string) =>
  Effect.gen(function* () {
    const majordomos = yield* Effect.serviceOption(MajordomoRepo);
    const ratings = yield* Effect.serviceOption(RatingRepo);
    const row = Option.isSome(majordomos) ? yield* majordomos.value.find(helperUserId) : null;
    const lifetimeHugs = Option.isSome(majordomos)
      ? yield* majordomos.value.lifetimeHugs(helperUserId)
      : 0;
    const summary = summariseRatings(
      Option.isSome(ratings) ? yield* ratings.value.recentForHelper(helperUserId, RATING_WINDOW) : []
    );
    return {
      majordomo: row?.status === 'active',
      rating: {
        count: summary.count,
        percentUp: summary.percentUp,
        // Compliments only alongside a shown percentage, like Uber Eats.
        compliments: summary.percentUp === null ? [] : summary.compliments.slice(0, 4)
      },
      lifetimeHugs
    };
  });

/** Which of these helpers are active Majordomos (none without the store). */
export const activeMajordomosAmong = (userIds: ReadonlyArray<string>) =>
  Effect.serviceOption(MajordomoRepo).pipe(
    Effect.flatMap((repo) =>
      Option.isNone(repo) ? Effect.succeed(new Set<string>()) : repo.value.activeAmong(userIds)
    )
  );

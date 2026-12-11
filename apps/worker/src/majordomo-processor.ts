import { MajordomoRepo } from '@repo/db';
import { majordomoPauseReason } from '@repo/onboarding/majordomo';
import { loadMajordomoFacts } from '@repo/onboarding/majordomo-facts';
import { Effect } from 'effect';

/**
 * Nightly Majordomo standing (Kay, 2026-12-11), after the hugs sweep: an
 * active Majordomo who no longer meets the standing rules (safety check
 * lapsed, a no-show, rating under 85%, 90 days without paid care) is paused;
 * a paused one who meets them again is active once more. Revoked stays
 * revoked. Contracts already accepted keep the rate they were frozen at.
 */
export const processMajordomoStanding = (now: Date) =>
  Effect.gen(function* () {
    const repo = yield* MajordomoRepo;
    let paused = 0;
    let resumed = 0;
    for (const row of yield* repo.list()) {
      if (row.status !== 'active' && row.status !== 'paused') continue;
      const facts = yield* loadMajordomoFacts(row.userId, now);
      if (facts === null) continue;
      const reason = majordomoPauseReason(facts, now);
      if (row.status === 'active' && reason !== null) {
        yield* repo.setStatus(row.userId, 'paused', reason);
        paused += 1;
      } else if (row.status === 'paused' && reason === null) {
        yield* repo.setStatus(row.userId, 'active', null);
        resumed += 1;
      } else if (row.status === 'paused' && reason !== null && reason !== row.pausedReason) {
        yield* repo.setStatus(row.userId, 'paused', reason);
      }
    }
    return { paused, resumed };
  });

import { MajordomoRepo, type MajordomoListRow } from '@repo/db';
import { reportCause } from '@repo/observability';
import { majordomoPauseReason } from '@repo/onboarding/majordomo';
import { loadMajordomoFacts } from '@repo/onboarding/majordomo-facts';
import { Effect, type Cause } from 'effect';

type Change = 'paused' | 'resumed' | 'none';

/** One Majordomo's standing: pause, resume, or update why they're paused.
 * Each write names the status it read, so an admin's revoke made during the
 * sweep is never undone. */
const reviewStanding = (row: MajordomoListRow, now: Date) =>
  Effect.gen(function* () {
    const repo = yield* MajordomoRepo;
    const facts = yield* loadMajordomoFacts(row.userId, now);
    if (facts === null) return 'none';
    const reason = majordomoPauseReason(facts, now);
    if (row.status === 'active' && reason !== null) {
      const changed = yield* repo.setStatus(row.userId, 'paused', reason, ['active']);
      return changed ? 'paused' : 'none';
    }
    if (row.status === 'paused' && reason === null) {
      const changed = yield* repo.setStatus(row.userId, 'active', null, ['paused']);
      return changed ? 'resumed' : 'none';
    }
    if (row.status === 'paused' && reason !== null && reason !== row.pausedReason) {
      yield* repo.setStatus(row.userId, 'paused', reason, ['paused']);
    }
    return 'none';
  }).pipe(Effect.map((change): Change => change));

/**
 * Nightly Majordomo standing (Kay, 2026-12-11), after the hugs sweep: an
 * active Majordomo who no longer meets the standing rules (safety check
 * lapsed, a no-show, rating under 85%, 90 days without paid care) is paused;
 * a paused one who meets them again is active once more. Revoked stays
 * revoked. Contracts already accepted keep the rate they were frozen at.
 *
 * Each helper is reviewed alone: one that fails is reported and counted, and
 * the rest still get their review tonight.
 */
export const processMajordomoStanding = (
  now: Date,
  report: (cause: Cause.Cause<unknown>, userId: string) => void = (cause, userId) =>
    reportCause(cause, { tags: { step: 'majordomo-standing' }, extra: { userId } })
) =>
  Effect.gen(function* () {
    const repo = yield* MajordomoRepo;
    let paused = 0;
    let resumed = 0;
    let failed = 0;
    for (const row of yield* repo.list()) {
      if (row.status !== 'active' && row.status !== 'paused') continue;
      const change = yield* reviewStanding(row, now).pipe(
        Effect.catchAllCause((cause) =>
          Effect.sync((): Change => {
            report(cause, row.userId);
            failed += 1;
            return 'none';
          })
        )
      );
      if (change === 'paused') paused += 1;
      if (change === 'resumed') resumed += 1;
    }
    return { paused, resumed, failed };
  });

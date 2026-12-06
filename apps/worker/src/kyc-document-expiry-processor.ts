import { KycDocumentRepo } from '@repo/db';
import { Effect } from 'effect';
import { scheduleProviderSearchReconcile } from './provider-search-jobs';

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far back the sweep looks. Re-indexing is idempotent, so a window of a
 * week covers a worker that was down for a few days at no extra risk. */
const LOOKBACK_DAYS = 7;

const startOfUtcDay = (at: Date) =>
  new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));

/**
 * Daily: re-index helpers whose approved credential has just lapsed (R9).
 *
 * Expiry is applied at read time wherever publishability is decided (a
 * document is valid through its expiry date), so this is index hygiene: the
 * search document still lists a credential-gated service until the helper is
 * re-indexed. Documents that expired before today and within the lookback
 * window are picked up.
 */
export const reconcileExpiredKycDocuments = (now: Date) =>
  Effect.gen(function* () {
    const repo = yield* KycDocumentRepo;
    const today = startOfUtcDay(now);
    const from = new Date(today.getTime() - LOOKBACK_DAYS * DAY_MS);
    const userIds = yield* repo.listUserIdsWithApprovedExpiringBetween(from, today);
    yield* Effect.forEach(userIds, scheduleProviderSearchReconcile, { concurrency: 5 });
    return { reindexed: userIds.length };
  });

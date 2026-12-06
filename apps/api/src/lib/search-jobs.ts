import { Effect } from 'effect';
import { scheduleFamilySearchReconcile } from './family-search-jobs';
import { scheduleProviderSearchReconcile } from './provider-search-jobs';

/** Re-indexes whichever side of the marketplace the user is listed on. A
 * verdict or approval change moves a helper's index cutoff as much as a
 * family's, and search filters on that cutoff before it re-verifies anything,
 * so a helper left with a stale (earlier) cutoff would stay hidden. */
export const scheduleSearchReconcileFor = (role: string | null, userId: string) =>
  role === 'family'
    ? scheduleFamilySearchReconcile(userId)
    : role === 'service-provider'
      ? scheduleProviderSearchReconcile(userId)
      : Effect.void;

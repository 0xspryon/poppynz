import { Effect } from 'effect';
import { scheduleFamilySearchReconcile } from './family-search-jobs';
import { scheduleProviderSearchReconcile } from './provider-search-jobs';

/** Re-indexes whichever side of the marketplace the user is listed on (see
 * the API's `scheduleSearchReconcileFor`). */
export const scheduleSearchReconcileFor = (role: string | null, userId: string) =>
  role === 'family'
    ? scheduleFamilySearchReconcile(userId)
    : role === 'service-provider'
      ? scheduleProviderSearchReconcile(userId)
      : Effect.void;

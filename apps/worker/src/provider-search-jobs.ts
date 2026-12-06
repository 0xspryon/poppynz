import { ProviderSearchOutboxRepo } from '@repo/db';
import { ProviderSearchQueue } from '@repo/queue';
import { Effect } from 'effect';

/** Same shape as the API's helper: outbox row, then the job; failures are
 * swallowed (the read path re-verifies, so a missed reconcile is a delay). */
export const scheduleProviderSearchReconcile = (userId: string) =>
  Effect.all({ queue: ProviderSearchQueue, outboxRepo: ProviderSearchOutboxRepo }).pipe(
    Effect.flatMap(({ queue, outboxRepo }) =>
      outboxRepo
        .createPending(userId)
        .pipe(Effect.flatMap((outbox) => queue.enqueueReconcile({ outboxId: outbox.id, userId })))
    ),
    Effect.catchAllCause(() => Effect.void),
    Effect.asVoid
  );

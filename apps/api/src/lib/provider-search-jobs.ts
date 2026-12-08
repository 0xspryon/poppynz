import { ProviderSearchQueue } from '@repo/queue';
import { ProviderSearchOutboxRepo } from '@repo/db';
import { Effect } from 'effect';
import { reportCause } from '@repo/observability';

export const scheduleProviderSearchReconcile = (userId: string) =>
  Effect.all({ queue: ProviderSearchQueue, outboxRepo: ProviderSearchOutboxRepo }).pipe(
    Effect.flatMap(({ queue, outboxRepo }) =>
      outboxRepo
        .createPending(userId)
        .pipe(Effect.flatMap((outbox) => queue.enqueueReconcile({ outboxId: outbox.id, userId })))
    ),
    // Best-effort: reported, never fails the caller.
    Effect.catchAllCause((cause) =>
      Effect.sync(() =>
        reportCause(cause, {
          tags: { queue: 'provider-search', step: 'schedule-reconcile' },
          extra: { userId }
        })
      )
    ),
    Effect.asVoid
  );

import { FamilySearchQueue } from '@repo/queue';
import { FamilySearchOutboxRepo } from '@repo/db';
import { Effect } from 'effect';
import { reportCause } from '@repo/observability';

export const scheduleFamilySearchReconcile = (userId: string) =>
  Effect.all({ queue: FamilySearchQueue, outboxRepo: FamilySearchOutboxRepo }).pipe(
    Effect.flatMap(({ queue, outboxRepo }) =>
      outboxRepo
        .createPending(userId)
        .pipe(Effect.flatMap((outbox) => queue.enqueueReconcile({ outboxId: outbox.id, userId })))
    ),
    // Best-effort: reported, never fails the caller.
    Effect.catchAllCause((cause) =>
      Effect.sync(() =>
        reportCause(cause, {
          tags: { queue: 'family-search', step: 'schedule-reconcile' },
          extra: { userId }
        })
      )
    ),
    Effect.asVoid
  );

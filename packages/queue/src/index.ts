import { redisConfig } from '@repo/env';
import { Queue, type JobsOptions, type QueueOptions } from 'bullmq';
import { Context, Data, Effect, Layer } from 'effect';

export const providerSearchQueueDefinition = {
  name: 'provider-search' as const,
  displayName: 'Provider Search' as const,
  type: 'bullmq' as const
};

export const approvalExpiryQueueDefinition = {
  name: 'approval-expiry' as const,
  displayName: 'Approval Expiry' as const,
  type: 'bullmq' as const
};

export const familySearchQueueDefinition = {
  name: 'family-search' as const,
  displayName: 'Family Search' as const,
  type: 'bullmq' as const
};

export const safetyVerificationQueueDefinition = {
  name: 'safety-verification' as const,
  displayName: 'Safety Verification' as const,
  type: 'bullmq' as const
};

export const contractBillingQueueDefinition = {
  name: 'contract-billing' as const,
  displayName: 'Contract Billing' as const,
  type: 'bullmq' as const
};

export const onboardingMailQueueDefinition = {
  name: 'onboarding-mail' as const,
  displayName: 'Onboarding Mail' as const,
  type: 'bullmq' as const
};

export const pointsQueueDefinition = {
  name: 'points' as const,
  displayName: 'Poppynz Points' as const,
  type: 'bullmq' as const
};

export const queues = [
  providerSearchQueueDefinition,
  familySearchQueueDefinition,
  approvalExpiryQueueDefinition,
  safetyVerificationQueueDefinition,
  contractBillingQueueDefinition,
  onboardingMailQueueDefinition,
  pointsQueueDefinition
] as const;

export const providerSearchJobNames = {
  reconcileProvider: 'reconcile-provider',
  reindexAllProviders: 'reindex-all-providers'
} as const;

export const familySearchJobNames = {
  reconcileFamily: 'reconcile-family',
  reindexAllFamilies: 'reindex-all-families'
} as const;

export const approvalExpiryJobNames = {
  notifyExpiring: 'notify-expiring-approvals'
} as const;

export const safetyVerificationJobNames = {
  /** Place a paid-for order with Credibled. Retried by the worker; past
   * SAFETY_VERIFICATION_ORDER_MAX_ATTEMPTS the charge is refunded. */
  placeOrder: 'place-safety-verification-order',
  /** Backstop for Credibled webhooks, which are never retried on failure —
   * this poll is the only recovery path for a dropped delivery. */
  reconcileStatuses: 'reconcile-safety-verification-statuses',
  /** Daily expiry sweep and pre-expiry reminders. */
  sweepExpiries: 'sweep-safety-verification-expiries',
  /** Backstop for payments whose browser tab closed or whose Stripe webhook
   * was lost: settles them, and cancels the ones abandoned for a day. */
  recoverPayments: 'recover-pending-payments'
} as const;

export const contractBillingJobNames = {
  /** Sessions, holds, captures, grace, suspension, resume and the
   * payment-readiness gate for every live contract (piece 3). */
  tick: 'contract-billing-tick'
} as const;

/** Every 15 minutes: a missed run catches up, since each cycle stores the
 * instants it is due at. */
export const contractBillingSchedulerId = 'contract-billing-tick';
export const contractBillingCronPattern = '*/15 * * * *';

export const onboardingMailJobNames = {
  /** Onboarding reminders and the "document accepted" mails. */
  tick: 'onboarding-mail-tick'
} as const;

/** Every 15 minutes, so a failed 10:00 reminder is tried again within the
 * hour, and 10:00 also exists in half-hour zones (Newfoundland). */
export const onboardingMailSchedulerId = 'onboarding-mail-tick';
export const onboardingMailCronPattern = '*/15 * * * *';

export const pointsJobNames = {
  /** Awards points for paid, settled sessions and qualifying referrals. */
  award: 'points-award'
} as const;

/** Daily at 03:15 (server time). Awarding is idempotent, so a missed or
 * repeated run only delays points, never doubles them. */
export const pointsSchedulerId = 'points-award-daily';
export const pointsCronPattern = '15 3 * * *';

/** One repeatable scheduler drives the daily run; upserted on worker boot. */
export const approvalExpirySchedulerId = 'approval-expiry-daily';
export const approvalExpiryCronPattern = '0 2 * * *';

export const safetyVerificationReconcileSchedulerId = 'safety-verification-reconcile';
// Every 15 minutes. Credibled logs a failed webhook delivery but never retries
// it, so this cadence bounds how long a completed check can sit unnoticed.
export const safetyVerificationReconcileCronPattern = '*/15 * * * *';
// Runs on the reconcile cadence above (every 15 minutes).
export const paymentRecoverySchedulerId = 'payment-recovery';
export const safetyVerificationExpirySchedulerId = 'safety-verification-expiry-daily';
export const safetyVerificationExpiryCronPattern = '30 2 * * *';

// outboxId stays nullable only for legacy delayed expiry jobs still sitting
// in Redis from before expiry reconciles were dropped (search-time DB
// verification made them redundant) — the worker creates the outbox row when
// such a job fires. New enqueues always carry an outbox id.
export type ReconcileProviderJob = { outboxId: string | null; userId: string };
export type ReindexAllProvidersJob = Record<string, never>;
export type ProviderSearchJobData = ReconcileProviderJob | ReindexAllProvidersJob;

// Family reconciles have no legacy delayed jobs, so every enqueue carries its
// outbox row id.
/** Places a paid check order with Credibled. Job and queue names are
 * unchanged from when the payload named a verification; a job queued under
 * the old `verificationId` payload will not resolve, and its order is picked
 * up by the worker's boot-time recovery sweep instead. */
export type PlaceCheckOrderJob = { orderId: string };
export type ReconcileSafetyVerificationsJob = Record<string, never>;
export type SweepSafetyVerificationExpiriesJob = Record<string, never>;
export type SafetyVerificationJobData =
  | PlaceCheckOrderJob
  | ReconcileSafetyVerificationsJob
  | SweepSafetyVerificationExpiriesJob;

export type ReconcileFamilyJob = { outboxId: string; userId: string };
export type ReindexAllFamiliesJob = Record<string, never>;
export type FamilySearchJobData = ReconcileFamilyJob | ReindexAllFamiliesJob;

export type EnqueuedJob = {
  id: string | undefined;
  name: string;
};

const providerSearchReconcileDeduplicationId = (userId: string) =>
  `provider-search-reconcile-${userId}`;
/** Shared by the admin reindex endpoint and the worker's boot reindex, so a
 * full rebuild already queued is never doubled up. */
export const providerSearchReindexDeduplicationId = 'provider-search-reindex';

export const familySearchReconcileDeduplicationId = (userId: string) =>
  `family-search-reconcile-${userId}`;
export const familySearchReindexDeduplicationId = 'family-search-reindex';

export class ProviderSearchQueueError extends Data.TaggedError('ProviderSearchQueueError')<{
  operation: 'enqueueReconcile' | 'enqueueReindex';
  cause: unknown;
}> {}

export class FamilySearchQueueError extends Data.TaggedError('FamilySearchQueueError')<{
  operation: 'enqueueReconcile' | 'enqueueReindex';
  cause: unknown;
}> {}

const parseRedisUrl = (url: string): QueueOptions['connection'] => {
  const parsed = new URL(url);

  return {
    host: parsed.hostname,
    port: parsed.port ? Number.parseInt(parsed.port, 10) : 6379,
    username: parsed.username || undefined,
    password: parsed.password || undefined
  };
};

export const redisConnectionConfig = redisConfig.pipe(
  Effect.map((config) => parseRedisUrl(config.url))
);

export const getRedisConnection = (): QueueOptions['connection'] =>
  Effect.runSync(redisConnectionConfig);

const defaultJobOptions: JobsOptions = {
  attempts: 10,
  backoff: { type: 'exponential', delay: 1_000 },
  removeOnComplete: { age: 86_400, count: 1_000 },
  removeOnFail: { age: 604_800, count: 5_000 }
};

export const makeProviderSearchQueue = (connection: QueueOptions['connection']) =>
  new Queue<ProviderSearchJobData>(providerSearchQueueDefinition.name, {
    connection,
    defaultJobOptions
  });

export class ProviderSearchQueue extends Context.Tag('@repo/queue/ProviderSearchQueue')<
  ProviderSearchQueue,
  {
    enqueueReconcile: (
      input: ReconcileProviderJob
    ) => Effect.Effect<EnqueuedJob, ProviderSearchQueueError>;
    enqueueReindex: () => Effect.Effect<EnqueuedJob, ProviderSearchQueueError>;
  }
>() {}

export const ProviderSearchQueueLive = Layer.effect(
  ProviderSearchQueue,
  redisConnectionConfig.pipe(
    Effect.map((connection) => {
      const queue = makeProviderSearchQueue(connection);

      return {
        enqueueReconcile: (input: ReconcileProviderJob) =>
          Effect.tryPromise({
            try: async () => {
              const job = await queue.add(
                providerSearchJobNames.reconcileProvider,
                { outboxId: input.outboxId, userId: input.userId },
                { deduplication: { id: providerSearchReconcileDeduplicationId(input.userId) } }
              );

              return { id: job.id, name: job.name };
            },
            catch: (cause) => new ProviderSearchQueueError({ operation: 'enqueueReconcile', cause })
          }),
        enqueueReindex: () =>
          Effect.tryPromise({
            try: async () => {
              const job = await queue.add(
                providerSearchJobNames.reindexAllProviders,
                {},
                { deduplication: { id: providerSearchReindexDeduplicationId } }
              );

              return { id: job.id, name: job.name };
            },
            catch: (cause) => new ProviderSearchQueueError({ operation: 'enqueueReindex', cause })
          })
      };
    })
  )
);

export const makeProviderSearchQueueTest = (
  implementation: Context.Tag.Service<ProviderSearchQueue>
) => Layer.succeed(ProviderSearchQueue, implementation);

export const makeFamilySearchQueue = (connection: QueueOptions['connection']) =>
  new Queue<FamilySearchJobData>(familySearchQueueDefinition.name, {
    connection,
    defaultJobOptions
  });

export class FamilySearchQueue extends Context.Tag('@repo/queue/FamilySearchQueue')<
  FamilySearchQueue,
  {
    enqueueReconcile: (
      input: ReconcileFamilyJob
    ) => Effect.Effect<EnqueuedJob, FamilySearchQueueError>;
    enqueueReindex: () => Effect.Effect<EnqueuedJob, FamilySearchQueueError>;
  }
>() {}

export const FamilySearchQueueLive = Layer.effect(
  FamilySearchQueue,
  redisConnectionConfig.pipe(
    Effect.map((connection) => {
      const queue = makeFamilySearchQueue(connection);

      return {
        enqueueReconcile: (input: ReconcileFamilyJob) =>
          Effect.tryPromise({
            try: async () => {
              const job = await queue.add(
                familySearchJobNames.reconcileFamily,
                { outboxId: input.outboxId, userId: input.userId },
                { deduplication: { id: familySearchReconcileDeduplicationId(input.userId) } }
              );

              return { id: job.id, name: job.name };
            },
            catch: (cause) => new FamilySearchQueueError({ operation: 'enqueueReconcile', cause })
          }),
        enqueueReindex: () =>
          Effect.tryPromise({
            try: async () => {
              const job = await queue.add(
                familySearchJobNames.reindexAllFamilies,
                {},
                { deduplication: { id: familySearchReindexDeduplicationId } }
              );

              return { id: job.id, name: job.name };
            },
            catch: (cause) => new FamilySearchQueueError({ operation: 'enqueueReindex', cause })
          })
      };
    })
  )
);

export const makeFamilySearchQueueTest = (implementation: Context.Tag.Service<FamilySearchQueue>) =>
  Layer.succeed(FamilySearchQueue, implementation);

export class SafetyVerificationQueueError extends Data.TaggedError('SafetyVerificationQueueError')<{
  operation: 'enqueueOrder';
  cause: unknown;
}> {}

export const makeSafetyVerificationQueue = (connection: QueueOptions['connection']) =>
  new Queue<SafetyVerificationJobData>(safetyVerificationQueueDefinition.name, {
    connection,
    defaultJobOptions
  });

export class SafetyVerificationQueue extends Context.Tag('@repo/queue/SafetyVerificationQueue')<
  SafetyVerificationQueue,
  {
    enqueueOrder: (
      input: PlaceCheckOrderJob
    ) => Effect.Effect<EnqueuedJob, SafetyVerificationQueueError>;
  }
>() {}

export const SafetyVerificationQueueLive = Layer.effect(
  SafetyVerificationQueue,
  redisConnectionConfig.pipe(
    Effect.map((connection) => {
      const queue = makeSafetyVerificationQueue(connection);

      return {
        enqueueOrder: (input: PlaceCheckOrderJob) =>
          Effect.tryPromise({
            try: async () => {
              const job = await queue.add(safetyVerificationJobNames.placeOrder, input, {
                // Deduplicated on the order id: a double-submit or a retried
                // request must never place two paid orders.
                deduplication: { id: `safety-verification-order-${input.orderId}` }
              });

              return { id: job.id, name: job.name };
            },
            catch: (cause) => new SafetyVerificationQueueError({ operation: 'enqueueOrder', cause })
          })
      };
    })
  )
);

export const makeSafetyVerificationQueueTest = (
  implementation: Context.Tag.Service<SafetyVerificationQueue>
) => Layer.succeed(SafetyVerificationQueue, implementation);

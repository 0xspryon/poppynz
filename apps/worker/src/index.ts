// First: starts error tracking before anything else loads.
import './instrument';
import express from 'express';
import { createQueueDashExpressMiddleware } from '@queuedash/api';
import { Queue, Worker, type Job } from 'bullmq';
import { Effect, Layer, ManagedRuntime } from 'effect';
import {
  flushErrorTracking,
  LeveledConsoleLogger,
  reportError,
  reportProblem
} from '@repo/observability';
import { onboardingReminderConfig, programRulesConfig, trustedOriginsConfig } from '@repo/env';
import { CredibledDefault } from '@repo/credibled';
import { MailerLive } from '@repo/mail';
import { NotificationHubLive } from '@repo/notify';
import { PaymentsLive } from '@repo/payments';
import { ContractBillingBaseLive, withCycleSettlement } from './billing-layer';
import { describeTick, processContractBillingTick } from './contract-billing-processor';
import { monitorScheduledRuns } from './cron-monitors';
import { processReconciliationTick } from './reconciliation-processor';
import { FamilySearchIndexDefault, ProviderSearchIndexDefault } from '@repo/typesense';
import {
  ApplicantInterviewRepoDefault,
  ApprovalRepoDefault,
  ApprovalRequestRepoDefault,
  BillingCustomerRepoDefault,
  CheckOrderRepoDefault,
  FamilySearchOutboxRepo,
  FamilySearchOutboxRepoDefault,
  KycDocumentRepoDefault,
  KycDocumentTypeRepoDefault,
  OnboardingMailRepoDefault,
  PointsRepoDefault,
  RatingRepoDefault,
  MajordomoRepoDefault,
  GiftPledgeRepoDefault,
  PaymentRepoDefault,
  ProviderSearchOutboxRepo,
  ProviderSearchOutboxRepoDefault,
  SafetyVerificationRepoDefault,
  ServiceNeededRepoDefault,
  ServiceOfferedRepoDefault,
  UserRepoDefault,
  TcDocumentRepoDefault,
  VouchRepoDefault
} from '@repo/db';
import {
  FamilySearchQueueLive,
  ProviderSearchQueueLive,
  SafetyVerificationQueueLive,
  approvalExpiryCronPattern,
  approvalExpiryJobNames,
  approvalExpiryQueueDefinition,
  approvalExpirySchedulerId,
  contractBillingCronPattern,
  contractBillingJobNames,
  contractBillingQueueDefinition,
  contractBillingSchedulerId,
  familySearchJobNames,
  familySearchQueueDefinition,
  familySearchReindexDeduplicationId,
  getRedisConnection,
  onboardingMailCronPattern,
  onboardingMailJobNames,
  onboardingMailQueueDefinition,
  onboardingMailSchedulerId,
  paymentRecoverySchedulerId,
  pointsCronPattern,
  pointsJobNames,
  pointsQueueDefinition,
  pointsSchedulerId,
  providerSearchJobNames,
  providerSearchQueueDefinition,
  providerSearchReindexDeduplicationId,
  queues,
  safetyVerificationExpiryCronPattern,
  safetyVerificationExpirySchedulerId,
  safetyVerificationJobNames,
  safetyVerificationQueueDefinition,
  safetyVerificationReconcileCronPattern,
  safetyVerificationReconcileSchedulerId,
  type PlaceCheckOrderJob
} from '@repo/queue';
import { processApprovalExpiryNotifications } from './approval-expiry-processor';
import { processPointsAward } from './points-processor';
import { processMajordomoStanding } from './majordomo-processor';
import { processGiftPledges } from './gift-pledge-processor';
import { checkTermsDrift, reportTermsDrift } from './terms-drift';
import { processFamilySearchJob } from './family-search-processor';
import {
  processDocumentAcceptances,
  processOnboardingReminders
} from './onboarding-mail-processor';
import { recoverPendingPayments } from './payment-recovery-processor';
import { processProviderSearchJob } from './provider-search-processor';
import { processSafetyVerificationExpiries } from './safety-verification-expiry-processor';
import { reconcileExpiredKycDocuments } from './kyc-document-expiry-processor';
import { placeCheckOrder, recoverUnplacedCheckOrders } from './safety-verification-order-processor';
import { reconcileCheckOrderStatuses } from './safety-verification-status-processor';

const WorkerBaseLive = Layer.mergeAll(
  // Contract billing (piece 3): repos, provider, mail and notifications.
  ContractBillingBaseLive,
  ProviderSearchIndexDefault,
  ProviderSearchOutboxRepoDefault,
  FamilySearchIndexDefault,
  FamilySearchOutboxRepoDefault,
  ApprovalRepoDefault,
  SafetyVerificationRepoDefault,
  CheckOrderRepoDefault,
  PaymentRepoDefault,
  // Settling a family's first payment saves its card.
  BillingCustomerRepoDefault,
  UserRepoDefault,
  CredibledDefault,
  // Same PAYMENTS_PROVIDER switch as the API (default `mock`).
  PaymentsLive,
  // A payment the recovery job settles hands its order to the place-order
  // job, exactly as the API's settle does.
  SafetyVerificationQueueLive,
  MailerLive,
  // The expiry sweep re-indexes a family whose verification lapsed, and a
  // helper whose approved credential lapsed (R9).
  FamilySearchQueueLive,
  ProviderSearchQueueLive,
  KycDocumentRepoDefault,
  // Onboarding mails: what each applicant still has to do.
  OnboardingMailRepoDefault,
  // Poppynz Points: the daily award sweep.
  PointsRepoDefault,
  RatingRepoDefault,
  MajordomoRepoDefault,
  GiftPledgeRepoDefault,
  // Terms drift: the published Terms, compared with the fee settings.
  TcDocumentRepoDefault,
  ApprovalRequestRepoDefault,
  KycDocumentTypeRepoDefault,
  ServiceOfferedRepoDefault,
  ServiceNeededRepoDefault,
  // Onboarding mails read where vetting stands (vouches or a call) to name
  // the applicant's next step.
  VouchRepoDefault,
  ApplicantInterviewRepoDefault,
  // Check-order transitions publish to the same Redis channels the API's SSE
  // stream subscribes to, so the applicant's page learns without a refresh.
  NotificationHubLive
);
// Contract-cycle payments settle through the one settle path (the recovery
// job included) with contract billing's own dependencies.
const WorkerLive = withCycleSettlement(WorkerBaseLive);
const runtime = ManagedRuntime.make(Layer.merge(WorkerLive, LeveledConsoleLogger));
const connection = getRedisConnection();

// Expiry mails link back to the primary UI (first trusted origin).
const uiOrigin = Effect.runSync(trustedOriginsConfig)
  .trustedOrigins.split(';')[0]!
  .trim()
  .replace(/\/$/, '');

// The rules staging may shorten (settle days, gift delivery hour). Read once:
// a malformed value stops the worker at boot instead of at the first sweep.
const programRules = Effect.runSync(programRulesConfig);

// A boot step that failed: logged, and reported to error tracking.
const bootStepFailed = (step: string) => (cause: unknown) => {
  console.error(cause);
  reportError(cause, { tags: { step } });
};

const providerSearchWorker = new Worker(
  providerSearchQueueDefinition.name,
  async (job) => {
    await runtime.runPromise(processProviderSearchJob(job));
  },
  {
    connection,
    concurrency: Number.parseInt(process.env.PROVIDER_SEARCH_WORKER_CONCURRENCY ?? '5', 10)
  }
);

const familySearchWorker = new Worker(
  familySearchQueueDefinition.name,
  async (job) => {
    await runtime.runPromise(processFamilySearchJob(job));
  },
  {
    connection,
    concurrency: Number.parseInt(process.env.FAMILY_SEARCH_WORKER_CONCURRENCY ?? '5', 10)
  }
);

// The workers below run the job schedulers' runs too: monitorScheduledRuns
// checks each such run in to its Rustrak cron monitor (./cron-monitors).
const safetyVerificationWorker = new Worker(
  safetyVerificationQueueDefinition.name,
  monitorScheduledRuns(async (job: Job) => {
    if (job.name === safetyVerificationJobNames.placeOrder) {
      const data = job.data as PlaceCheckOrderJob;
      const outcome = await runtime.runPromise(placeCheckOrder(data.orderId));
      console.log(`safety-verification order: ${outcome}`);
      return;
    }

    if (job.name === safetyVerificationJobNames.reconcileStatuses) {
      const summary = await runtime.runPromise(reconcileCheckOrderStatuses);
      console.log(
        `safety-verification reconcile: ${summary.advanced} advanced, ` +
          `${summary.unreachable} unreachable, ${summary.failed} failed of ${summary.checked}`
      );
      return;
    }

    if (job.name === safetyVerificationJobNames.recoverPayments) {
      const summary = await runtime.runPromise(recoverPendingPayments(new Date()));
      console.log(
        `payment recovery: ${summary.captured} captured, ${summary.failed} failed ` +
          `(${summary.abandoned} abandoned), ${summary.errors} errors of ${summary.checked}`
      );
      return;
    }

    if (job.name === safetyVerificationJobNames.sweepExpiries) {
      const summary = await runtime.runPromise(
        processSafetyVerificationExpiries(new Date(), uiOrigin)
      );
      console.log(
        `safety-verification expiry sweep: ${summary.lapsed} lapsed, ` +
          `${summary.notified} notified, ${summary.failed} failed of ${summary.candidates}`
      );
      const credentials = await runtime.runPromise(reconcileExpiredKycDocuments(new Date()));
      console.log(`kyc document expiry sweep: ${credentials.reindexed} helper(s) re-indexed`);
      return;
    }

    console.warn(`safety-verification: unknown job ${job.name}`);
  }),
  {
    connection,
    // Orders spend money — keep concurrency low enough that a burst can't
    // outrun the per-record idempotency guards.
    concurrency: Number.parseInt(process.env.SAFETY_VERIFICATION_WORKER_CONCURRENCY ?? '3', 10)
  }
);

const approvalExpiryWorker = new Worker(
  approvalExpiryQueueDefinition.name,
  monitorScheduledRuns(async () => {
    const summary = await runtime.runPromise(
      processApprovalExpiryNotifications(new Date(), uiOrigin)
    );
    console.log(
      `approval-expiry sweep: ${summary.notified} notified, ${summary.skipped} skipped, ${summary.failed} failed of ${summary.candidates} candidates`
    );
  }),
  { connection, concurrency: 1 }
);

// Terms drift (terms-drift.ts): do the published Terms still say what the fee
// and cancellation settings charge? Checked at boot, so a deploy that changed
// a setting reports at once, and with the daily sweep. A disagreement is a
// warning issue in Rustrak; the check failing to run is reported as an error
// and never fails the job it rides on.
const runTermsDriftCheck = () =>
  runtime
    .runPromise(checkTermsDrift)
    .then((result) => console.log(reportTermsDrift(result, reportProblem)))
    .catch(bootStepFailed('terms-drift'));
void runTermsDriftCheck();

const pointsWorker = new Worker(
  pointsQueueDefinition.name,
  monitorScheduledRuns(async (job: Job) => {
    if (job.name !== pointsJobNames.award) {
      console.warn(`points: unknown job ${job.name}`);
      return;
    }
    const summary = await runtime.runPromise(
      processPointsAward(new Date(), programRules.pointsSettleDays)
    );
    console.log(
      `points sweep: ${summary.paidHours} paid-hours award(s), ${summary.referralBonuses} referral bonus(es)`
    );
    // Majordomo standing runs after the hugs and ratings of the day.
    const standing = await runtime.runPromise(processMajordomoStanding(new Date()));
    console.log(
      `majordomo standing: ${standing.paused} paused, ${standing.resumed} resumed, ${standing.failed} failed`
    );
    await runTermsDriftCheck();
  }),
  { connection, concurrency: 1 }
);

const contractBillingWorker = new Worker(
  contractBillingQueueDefinition.name,
  monitorScheduledRuns(async (job: Job) => {
    if (job.name !== contractBillingJobNames.tick) {
      console.warn(`contract-billing: unknown job ${job.name}`);
      return;
    }
    const summary = await runtime.runPromise(processContractBillingTick(new Date()));
    console.log(describeTick(summary));
    // Tier 3 step 5: the daily reconciliation with the provider (it checks
    // RECONCILIATION_INTERVAL_HOURS itself and never fails this job).
    console.log(await runtime.runPromise(processReconciliationTick(new Date())));
  }),
  // One tick at a time: ticks are idempotent, but there is nothing to gain
  // from two racing over the same contracts.
  { connection, concurrency: 1 }
);

const onboardingMailWorker = new Worker(
  onboardingMailQueueDefinition.name,
  monitorScheduledRuns(async () => {
    const accepted = await runtime.runPromise(processDocumentAcceptances(new Date(), uiOrigin));
    console.log(`documents accepted: ${accepted.sent} mailed, ${accepted.failed} failed`);
    const gifts = await runtime.runPromise(
      processGiftPledges(new Date(), uiOrigin, programRules.giftDeliveryHour)
    );
    console.log(`gift certificates: ${gifts.delivered} sent, ${gifts.failed} failed`);
    if (Effect.runSync(onboardingReminderConfig) === 'disabled') return;
    const reminders = await runtime.runPromise(processOnboardingReminders(new Date(), uiOrigin));
    console.log(
      `onboarding reminders: ${reminders.sent} sent, ${reminders.failed} failed of ${reminders.candidates} candidates`
    );
  }),
  { connection, concurrency: 1 }
);

// A job that threw (BullMQ marks it failed, and retries it if it has
// attempts left): report it with its queue and job name.
for (const worker of [
  providerSearchWorker,
  familySearchWorker,
  safetyVerificationWorker,
  approvalExpiryWorker,
  contractBillingWorker,
  onboardingMailWorker
]) {
  worker.on('failed', (job, error) => {
    reportError(error, {
      tags: { queue: worker.name, job: job?.name ?? 'unknown' },
      extra: { jobId: job?.id, attemptsMade: job?.attemptsMade }
    });
  });
}

const contractBillingQueue = new Queue(contractBillingQueueDefinition.name, { connection });

void contractBillingQueue
  .upsertJobScheduler(
    contractBillingSchedulerId,
    { pattern: contractBillingCronPattern },
    { name: contractBillingJobNames.tick, data: {} }
  )
  .catch(bootStepFailed('schedule-contract-billing'));

const onboardingMailQueue = new Queue(onboardingMailQueueDefinition.name, { connection });

void onboardingMailQueue
  .upsertJobScheduler(
    onboardingMailSchedulerId,
    { pattern: onboardingMailCronPattern },
    { name: onboardingMailJobNames.tick, data: {} }
  )
  .catch(bootStepFailed('schedule-onboarding-mail'));

const approvalExpiryQueue = new Queue(approvalExpiryQueueDefinition.name, { connection });

// Repeatable daily sweep at 02:00 (server timezone). Upsert is idempotent
// across worker restarts and updates the schedule if the pattern changes.
const scheduleApprovalExpirySweep = async () => {
  await approvalExpiryQueue.upsertJobScheduler(
    approvalExpirySchedulerId,
    { pattern: approvalExpiryCronPattern },
    { name: approvalExpiryJobNames.notifyExpiring, data: {} }
  );
};

void scheduleApprovalExpirySweep().catch(bootStepFailed('schedule-approval-expiry'));

const pointsQueue = new Queue(pointsQueueDefinition.name, { connection });

void pointsQueue
  .upsertJobScheduler(
    pointsSchedulerId,
    { pattern: pointsCronPattern },
    { name: pointsJobNames.award, data: {} }
  )
  .catch(bootStepFailed('schedule-points'));

const safetyVerificationQueue = new Queue(safetyVerificationQueueDefinition.name, { connection });

const scheduleSafetyVerificationJobs = async () => {
  // The reconcile poll is the ONLY recovery path for a dropped Credibled
  // webhook — they log a failed delivery and never retry it.
  await safetyVerificationQueue.upsertJobScheduler(
    safetyVerificationReconcileSchedulerId,
    { pattern: safetyVerificationReconcileCronPattern },
    { name: safetyVerificationJobNames.reconcileStatuses, data: {} }
  );
  // Backstop for payments neither the browser nor a webhook settled.
  await safetyVerificationQueue.upsertJobScheduler(
    paymentRecoverySchedulerId,
    { pattern: safetyVerificationReconcileCronPattern },
    { name: safetyVerificationJobNames.recoverPayments, data: {} }
  );
  await safetyVerificationQueue.upsertJobScheduler(
    safetyVerificationExpirySchedulerId,
    { pattern: safetyVerificationExpiryCronPattern },
    { name: safetyVerificationJobNames.sweepExpiries, data: {} }
  );
};

void scheduleSafetyVerificationJobs().catch(bootStepFailed('schedule-safety-verification'));

// Orders charged but never placed — a queue job lost between the charge and
// the order would otherwise leave somebody paid-up with nothing happening.
void runtime
  .runPromise(recoverUnplacedCheckOrders)
  .then(({ recovered }) => {
    if (recovered > 0) {
      console.log(`safety-verification: recovered ${recovered} unordered check(s) on boot`);
    }
  })
  .catch(bootStepFailed('recover-unplaced-check-orders'));

const queueDashQueues = queues.map((queue) => ({
  queue: new Queue(queue.name, { connection }),
  displayName: queue.displayName,
  type: queue.type
}));

const providerSearchQueue = new Queue(providerSearchQueueDefinition.name, { connection });
const familySearchQueue = new Queue(familySearchQueueDefinition.name, { connection });

const enqueueUnresolvedOutboxRows = async () => {
  const rows = await runtime.runPromise(
    ProviderSearchOutboxRepo.pipe(Effect.flatMap((repo) => repo.listUnresolved(1_000)))
  );

  await Promise.all(
    rows.map((row) =>
      providerSearchQueue.add(
        providerSearchJobNames.reconcileProvider,
        { outboxId: row.id, userId: row.userId },
        { deduplication: { id: `provider-search-reconcile-${row.userId}` } }
      )
    )
  );
};

void enqueueUnresolvedOutboxRows().catch(bootStepFailed('enqueue-provider-outbox'));

const enqueueUnresolvedFamilyOutboxRows = async () => {
  const rows = await runtime.runPromise(
    FamilySearchOutboxRepo.pipe(Effect.flatMap((repo) => repo.listUnresolved(1_000)))
  );

  await Promise.all(
    rows.map((row) =>
      familySearchQueue.add(
        familySearchJobNames.reconcileFamily,
        { outboxId: row.id, userId: row.userId },
        { deduplication: { id: `family-search-reconcile-${row.userId}` } }
      )
    )
  );
};

void enqueueUnresolvedFamilyOutboxRows().catch(bootStepFailed('enqueue-family-outbox'));

// Full rebuild of both search indexes on every launch. A fresh Typesense has
// no collections at all (until now only an admin-triggered reindex created
// them, so every search 502'd on a new stack), and a restart is also the
// moment the index is most likely to have drifted from the database. The
// rebuild is idempotent, reads the DB as the source of truth, and dedupes
// against a reindex an admin may already have queued.
const enqueueFullReindexOnBoot = async () => {
  await Promise.all([
    providerSearchQueue.add(
      providerSearchJobNames.reindexAllProviders,
      {},
      { deduplication: { id: providerSearchReindexDeduplicationId } }
    ),
    familySearchQueue.add(
      familySearchJobNames.reindexAllFamilies,
      {},
      { deduplication: { id: familySearchReindexDeduplicationId } }
    )
  ]);
  console.log('search: queued a full reindex of providers and families on boot');
};

void enqueueFullReindexOnBoot().catch(bootStepFailed('reindex-on-boot'));

const app = express();

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/queues', (req, res, next) => {
  const username = process.env.QUEUE_UI_USERNAME;
  const password = process.env.QUEUE_UI_PASSWORD;

  if (!username || !password) return next();

  const header = req.headers.authorization;
  const expected = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;

  if (header === expected) return next();

  res.setHeader('WWW-Authenticate', 'Basic realm="Queue UI"');
  res.status(401).send('Unauthorized');
});

app.use(
  '/queues',
  createQueueDashExpressMiddleware({
    ctx: { queues: queueDashQueues }
  })
);

const port = Number.parseInt(process.env.WORKER_HTTP_PORT ?? '3001', 10);
const server = app.listen(port, () => {
  console.log(`Worker HTTP server listening on ${port}`);
});

const shutdown = async () => {
  server.close();
  await providerSearchWorker.close();
  await providerSearchQueue.close();
  await familySearchWorker.close();
  await familySearchQueue.close();
  await approvalExpiryWorker.close();
  await approvalExpiryQueue.close();
  await safetyVerificationWorker.close();
  await safetyVerificationQueue.close();
  await contractBillingWorker.close();
  await contractBillingQueue.close();
  await onboardingMailWorker.close();
  await onboardingMailQueue.close();
  await pointsWorker.close();
  await pointsQueue.close();
  await Promise.all(queueDashQueues.map(({ queue }) => queue.close()));
  await runtime.dispose();
  await flushErrorTracking();
};

process.on('SIGTERM', () => {
  void shutdown().then(() => process.exit(0));
});

process.on('SIGINT', () => {
  void shutdown().then(() => process.exit(0));
});

import { withCronMonitor, type CronMonitor } from '@repo/observability';
import {
  approvalExpiryCronPattern,
  approvalExpirySchedulerId,
  contractBillingCronPattern,
  contractBillingSchedulerId,
  onboardingMailCronPattern,
  onboardingMailSchedulerId,
  paymentRecoverySchedulerId,
  pointsCronPattern,
  pointsSchedulerId,
  safetyVerificationExpiryCronPattern,
  safetyVerificationExpirySchedulerId,
  safetyVerificationReconcileCronPattern,
  safetyVerificationReconcileSchedulerId
} from '@repo/queue';

// One Rustrak cron monitor per job scheduler the worker upserts on boot,
// slugged by the scheduler id, with the scheduler's own pattern. A new
// scheduler gets its line here too.
export const cronMonitors: ReadonlyMap<string, CronMonitor> = new Map(
  [
    {
      slug: contractBillingSchedulerId,
      schedule: contractBillingCronPattern,
      maxRuntimeMinutes: 15
    },
    { slug: onboardingMailSchedulerId, schedule: onboardingMailCronPattern, maxRuntimeMinutes: 15 },
    {
      slug: safetyVerificationReconcileSchedulerId,
      schedule: safetyVerificationReconcileCronPattern,
      maxRuntimeMinutes: 15
    },
    {
      slug: paymentRecoverySchedulerId,
      schedule: safetyVerificationReconcileCronPattern,
      maxRuntimeMinutes: 15
    },
    { slug: approvalExpirySchedulerId, schedule: approvalExpiryCronPattern, maxRuntimeMinutes: 60 },
    { slug: pointsSchedulerId, schedule: pointsCronPattern, maxRuntimeMinutes: 30 },
    {
      slug: safetyVerificationExpirySchedulerId,
      schedule: safetyVerificationExpiryCronPattern,
      maxRuntimeMinutes: 60
    }
  ].map((monitor) => [monitor.slug, monitor] as const)
);

type ScheduledJob = { readonly repeatJobKey?: string };

/**
 * Wraps a BullMQ processor so each run a job scheduler fired checks in to
 * its cron monitor. BullMQ sets `repeatJobKey` to the scheduler id on those
 * runs only; jobs added one-off to the same queue (a Credibled order, a
 * search reindex) run unmonitored.
 */
export const monitorScheduledRuns =
  <J extends ScheduledJob, A>(
    process: (job: J) => Promise<A>,
    monitors: ReadonlyMap<string, CronMonitor> = cronMonitors
  ) =>
  (job: J): Promise<A> => {
    const monitor = job.repeatJobKey === undefined ? undefined : monitors.get(job.repeatJobKey);
    return monitor ? withCronMonitor(monitor, () => process(job)) : process(job);
  };

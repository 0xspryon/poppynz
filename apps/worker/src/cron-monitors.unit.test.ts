import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  approvalExpiryCronPattern,
  approvalExpirySchedulerId,
  contractBillingSchedulerId,
  onboardingMailSchedulerId,
  paymentRecoverySchedulerId,
  pointsSchedulerId,
  safetyVerificationExpiryCronPattern,
  safetyVerificationExpirySchedulerId,
  safetyVerificationReconcileCronPattern,
  safetyVerificationReconcileSchedulerId
} from '@repo/queue';

const withCronMonitor = vi.hoisted(() =>
  vi.fn((_monitor: unknown, run: () => Promise<unknown>) => run())
);
vi.mock('@repo/observability', () => ({ withCronMonitor }));

const { cronMonitors, monitorScheduledRuns } = await import('./cron-monitors');

beforeEach(() => {
  withCronMonitor.mockClear();
});

describe('monitorScheduledRuns', () => {
  it('runs a scheduler-fired job under its cron monitor', async () => {
    const process = vi.fn(async (job: { repeatJobKey?: string }) => `ran ${job.repeatJobKey}`);

    const result = await monitorScheduledRuns(process)({ repeatJobKey: approvalExpirySchedulerId });

    expect(result).toBe(`ran ${approvalExpirySchedulerId}`);
    expect(withCronMonitor).toHaveBeenCalledOnce();
    expect(withCronMonitor.mock.calls[0]?.[0]).toEqual({
      slug: approvalExpirySchedulerId,
      schedule: approvalExpiryCronPattern,
      maxRuntimeMinutes: 60
    });
  });

  it('runs a one-off job in the same queue unmonitored', async () => {
    const process = vi.fn(async () => 'placed');

    expect(await monitorScheduledRuns(process)({})).toBe('placed');
    expect(withCronMonitor).not.toHaveBeenCalled();
  });

  it('runs a job from a scheduler without a monitor unmonitored', async () => {
    const process = vi.fn(async () => 'legacy');

    expect(await monitorScheduledRuns(process)({ repeatJobKey: 'retired-scheduler' })).toBe(
      'legacy'
    );
    expect(withCronMonitor).not.toHaveBeenCalled();
  });

  it('passes a failed run through, so BullMQ still marks the job failed', async () => {
    const process = vi.fn(() => Promise.reject(new Error('db down')));

    await expect(
      monitorScheduledRuns(process)({ repeatJobKey: contractBillingSchedulerId })
    ).rejects.toThrow('db down');
  });
});

describe('cronMonitors', () => {
  it('watches every job scheduler on its own pattern', () => {
    expect([...cronMonitors.keys()].sort()).toEqual(
      [
        contractBillingSchedulerId,
        onboardingMailSchedulerId,
        safetyVerificationReconcileSchedulerId,
        paymentRecoverySchedulerId,
        approvalExpirySchedulerId,
        safetyVerificationExpirySchedulerId,
        pointsSchedulerId
      ].sort()
    );
    expect(cronMonitors.get(paymentRecoverySchedulerId)?.schedule).toBe(
      safetyVerificationReconcileCronPattern
    );
    expect(cronMonitors.get(safetyVerificationExpirySchedulerId)?.schedule).toBe(
      safetyVerificationExpiryCronPattern
    );
  });
});

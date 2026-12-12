import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import * as Sentry from '@sentry/bun';
import { Cause, Data, Effect } from 'effect';
import {
  cronCheckinMarginMinutes,
  flushErrorTracking,
  initErrorTracking,
  LeveledConsoleLogger,
  reportCause,
  reportError,
  reportProblem,
  withCronMonitor
} from './index';

class RepoFailure extends Data.TaggedError('RepoFailure')<{ readonly reason: string }> {}

// A stand-in for Rustrak's ingest endpoint: collects every envelope item.
const items: Array<{ type: string; body: string }> = [];
let server: ReturnType<typeof Bun.serve>;

const itemsOf = (type: string) => items.filter((item) => item.type === type);

beforeAll(() => {
  server = Bun.serve({
    port: 0,
    async fetch(request) {
      const lines = (await request.text()).split('\n');
      for (let index = 1; index < lines.length - 1; index += 2) {
        const header = JSON.parse(lines[index]!) as { type: string };
        items.push({ type: header.type, body: lines[index + 1]! });
      }
      return new Response('{}');
    }
  });
});

afterAll(() => {
  server.stop(true);
});

describe('error tracking', () => {
  it('stays off without a DSN', () => {
    expect(initErrorTracking('test', {})).toBe(false);
    expect(initErrorTracking('test', { SENTRY_DSN: '  ' })).toBe(false);
  });

  it('sends errors, Effect causes and console logs to the DSN', async () => {
    const on = initErrorTracking('test-service', {
      SENTRY_DSN: `http://publickey@127.0.0.1:${server.port}/42`,
      ENVIRONMENT: 'staging',
      SENTRY_RELEASE: 'abc123'
    });
    expect(on).toBe(true);

    // No framework hooks that would need diagnostics-channel injection.
    const active = Sentry.getClient()
      ?.getOptions()
      .integrations.map((integration) => integration.name);
    expect(active).toContain('OnUncaughtException');
    expect(active).toContain('ConsoleLogs');
    expect(active).not.toContain('Hono');
    expect(active).not.toContain('Express');

    reportError(new Error('plain failure'), { tags: { queue: 'provider-search' } });
    reportCause(Cause.fail(new RepoFailure({ reason: 'db down' })), {
      extra: { userId: 'u1' }
    });
    reportProblem('the Terms disagree with the settings', {
      tags: { check: 'terms-drift' },
      extra: { findings: ['9.3 helper service fee'] }
    });
    console.error('worker: something broke');
    await flushErrorTracking(5_000);

    const events = itemsOf('event').map((item) => JSON.parse(item.body));
    const plain = events.find((event) => event.exception?.values?.[0]?.value === 'plain failure');
    expect(plain).toMatchObject({
      environment: 'staging',
      release: 'abc123',
      tags: { service: 'test-service', queue: 'provider-search' }
    });

    // A problem is a warning issue, grouped by its check whatever the details.
    const problem = events.find((event) => event.message === 'the Terms disagree with the settings');
    expect(problem).toMatchObject({
      level: 'warning',
      fingerprint: ['problem', 'terms-drift'],
      tags: { service: 'test-service', check: 'terms-drift' },
      extra: { findings: ['9.3 helper service fee'] }
    });

    const repo = events.find((event) => event.exception?.values?.[0]?.type === 'RepoFailure');
    expect(repo?.extra?.userId).toBe('u1');
    expect(String(repo?.extra?.cause)).toContain('RepoFailure');

    const logs = itemsOf('log').flatMap((item) => JSON.parse(item.body).items);
    expect(logs).toContainEqual(
      expect.objectContaining({ level: 'error', body: 'worker: something broke' })
    );
  });
});

describe('withCronMonitor', () => {
  const monitor = { slug: 'nightly-sweep', schedule: '0 2 * * *', maxRuntimeMinutes: 30 };
  const checkInsFor = (slug: string) =>
    itemsOf('check_in')
      .map((item) => JSON.parse(item.body))
      .filter((checkIn) => checkIn.monitor_slug === slug);

  // Started by the tests above when they ran first; start it otherwise.
  beforeAll(() => {
    if (Sentry.getClient()) return;
    initErrorTracking('test-service', {
      SENTRY_DSN: `http://publickey@127.0.0.1:${server.port}/42`,
      ENVIRONMENT: 'staging'
    });
  });

  it('checks in when a run starts and when it succeeds, with the schedule', async () => {
    const result = await withCronMonitor(monitor, async () => 'done', 'UTC');
    await flushErrorTracking(5_000);

    expect(result).toBe('done');
    const [started, finished] = checkInsFor('nightly-sweep');
    expect(started).toMatchObject({
      status: 'in_progress',
      environment: 'staging',
      monitor_config: {
        schedule: { type: 'crontab', value: '0 2 * * *' },
        checkin_margin: cronCheckinMarginMinutes,
        max_runtime: 30,
        timezone: 'UTC'
      }
    });
    expect(finished).toMatchObject({ status: 'ok', check_in_id: started.check_in_id });
    expect(typeof finished.duration).toBe('number');
  });

  it('checks in an error and rethrows when a run fails', async () => {
    const failing = { ...monitor, slug: 'failing-sweep' };
    await expect(
      withCronMonitor(failing, () => Promise.reject(new Error('db down')), 'UTC')
    ).rejects.toThrow('db down');
    await flushErrorTracking(5_000);

    expect(checkInsFor('failing-sweep').map((checkIn) => checkIn.status)).toEqual([
      'in_progress',
      'error'
    ]);
  });
});

describe('LeveledConsoleLogger', () => {
  it('writes each Effect log level through its own console method, in logfmt', () => {
    const warn = spyOn(console, 'warn').mockImplementation(() => {});
    const error = spyOn(console, 'error').mockImplementation(() => {});
    const info = spyOn(console, 'info').mockImplementation(() => {});

    Effect.runSync(
      Effect.all([
        Effect.logInfo('all good'),
        Effect.logWarning('careful'),
        Effect.logError('broken')
      ]).pipe(Effect.provide(LeveledConsoleLogger))
    );

    expect(String(info.mock.calls[0]?.[0])).toContain('level=INFO');
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/level=WARN .*message=careful/);
    expect(String(error.mock.calls[0]?.[0])).toMatch(/level=ERROR .*message=broken/);

    warn.mockRestore();
    error.mockRestore();
    info.mockRestore();
  });
});

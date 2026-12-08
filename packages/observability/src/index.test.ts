import { afterAll, beforeAll, describe, expect, it, spyOn } from 'bun:test';
import * as Sentry from '@sentry/bun';
import { Cause, Data, Effect } from 'effect';
import {
  flushErrorTracking,
  initErrorTracking,
  LeveledConsoleLogger,
  reportCause,
  reportError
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
    console.error('worker: something broke');
    await flushErrorTracking(5_000);

    const events = itemsOf('event').map((item) => JSON.parse(item.body));
    const plain = events.find((event) => event.exception?.values?.[0]?.value === 'plain failure');
    expect(plain).toMatchObject({
      environment: 'staging',
      release: 'abc123',
      tags: { service: 'test-service', queue: 'provider-search' }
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

import { Hono } from 'hono';
import { requestId } from 'hono/request-id';
import { Cause, Data, Effect, Exit, Layer, ManagedRuntime } from 'effect';
import { afterAll, describe, expect, it } from 'vitest';
import type { ReportContext } from '@repo/observability';
import type { HonoEnv } from '../app-env';
import { reportServerErrors, trackFailures } from './error-reporting';

class NotFound extends Data.TaggedError('NotFound') {}
class RepoDown extends Data.TaggedError('RepoDown') {}

const runtime = ManagedRuntime.make(Layer.empty);
afterAll(() => runtime.dispose());

const setup = () => {
  const reported: Array<{ kind: 'cause' | 'error'; value: unknown; context: ReportContext }> = [];
  const reporter = {
    cause: (value: Cause.Cause<unknown>, context: ReportContext) =>
      reported.push({ kind: 'cause', value, context }),
    error: (value: unknown, context: ReportContext) =>
      reported.push({ kind: 'error', value, context })
  };

  // Like a route handler: runs a program, maps the exit to a response itself.
  const respondTo = (program: Effect.Effect<string, NotFound | RepoDown>) => async (c: any) => {
    const exit = await c.get('runtime').runPromiseExit(program);
    if (Exit.isSuccess(exit)) return c.text(exit.value);
    const failure = Cause.failureOption(exit.cause);
    if (failure._tag === 'Some' && failure.value._tag === 'NotFound') return c.text('nope', 404);
    return c.text('boom', 500);
  };

  const app = new Hono<HonoEnv>()
    .use('*', requestId())
    .use('*', reportServerErrors(runtime as never, reporter))
    .get('/ok', respondTo(Effect.succeed('fine')))
    .get('/missing/:id', respondTo(Effect.fail(new NotFound())))
    .get('/repo/:id', respondTo(Effect.fail(new RepoDown())))
    .get('/defect', respondTo(Effect.die(new Error('kaput'))))
    .get('/bare', (c) => c.text('down', 503))
    .get('/throws', () => {
      throw new Error('thrown');
    })
    .onError((_error, c) => c.text('handled by onError', 500));

  return { app, reported };
};

describe('reportServerErrors', () => {
  it('reports nothing for successes and 4xx typed failures', async () => {
    const { app, reported } = setup();
    expect((await app.request('/ok')).status).toBe(200);
    expect((await app.request('/missing/1')).status).toBe(404);
    expect(reported).toEqual([]);
  });

  it('reports a typed failure mapped to a 500 with its cause and the route', async () => {
    const { app, reported } = setup();
    const response = await app.request('/repo/42');

    expect(response.status).toBe(500);
    expect(reported).toHaveLength(1);
    const [report] = reported;
    expect(report!.kind).toBe('cause');
    expect(Cause.squash(report!.value as Cause.Cause<unknown>)).toBeInstanceOf(RepoDown);
    expect(report!.context.tags).toEqual({ route: 'GET /repo/:id', status: '500' });
    expect(report!.context.extra).toMatchObject({
      path: '/repo/42',
      requestId: response.headers.get('X-Request-Id')
    });
  });

  it('reports a defect', async () => {
    const { app, reported } = setup();
    await app.request('/defect');

    expect(reported).toHaveLength(1);
    expect(Cause.isDie(reported[0]!.value as Cause.Cause<unknown>)).toBe(true);
  });

  it('reports a 5xx that ran no program as a bare error', async () => {
    const { app, reported } = setup();
    await app.request('/bare');

    expect(reported).toHaveLength(1);
    expect(reported[0]!.kind).toBe('error');
    expect(String(reported[0]!.value)).toContain('GET /bare answered 503');
  });

  it('leaves thrown errors to onError', async () => {
    const { app, reported } = setup();
    expect((await app.request('/throws')).status).toBe(500);
    expect(reported).toEqual([]);
  });
});

describe('trackFailures', () => {
  it('passes exits through and sees only failures', async () => {
    const seen: Array<Cause.Cause<unknown>> = [];
    const tracked = trackFailures(runtime, (cause) => seen.push(cause));

    expect(await tracked.runPromiseExit(Effect.succeed(1))).toEqual(Exit.succeed(1));
    const failed = await tracked.runPromiseExit(Effect.fail('no'));
    expect(Exit.isFailure(failed)).toBe(true);
    expect(seen).toHaveLength(1);
    expect(await tracked.runPromise(Effect.succeed(2))).toBe(2);
  });
});

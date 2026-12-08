import type { MiddlewareHandler } from 'hono';
import type { HonoEnv } from '../app-env';
import { Cause, Exit } from 'effect';
import type { ManagedRuntime } from 'effect';
import { reportCause, reportError, type ReportContext } from '@repo/observability';

type AnyRuntime = ManagedRuntime.ManagedRuntime<any, any>;

/**
 * The runtime, except that `runPromiseExit` hands every failed exit to
 * `onFailure` before returning it. Route handlers run their programs through
 * it and map the exit to a response themselves, so this is the one place a
 * defect or an infrastructure failure behind a 500 is still visible.
 */
export const trackFailures = <R extends AnyRuntime>(
  runtime: R,
  onFailure: (cause: Cause.Cause<unknown>) => void
): R =>
  new Proxy(runtime, {
    get(target, property) {
      if (property === 'runPromiseExit') {
        return (...args: Parameters<R['runPromiseExit']>) =>
          (target.runPromiseExit as (...a: typeof args) => Promise<Exit.Exit<unknown, unknown>>)(
            ...args
          ).then((exit) => {
            if (Exit.isFailure(exit)) onFailure(exit.cause);
            return exit;
          });
      }
      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });

type Reporter = {
  readonly cause: (cause: Cause.Cause<unknown>, context: ReportContext) => void;
  readonly error: (error: unknown, context: ReportContext) => void;
};

const defaultReporter: Reporter = { cause: reportCause, error: reportError };

/**
 * Reports a request answered with a 5xx: the failure of the last Effect
 * program it ran (the one behind the response), or the bare status if it ran
 * none. Typed failures a handler maps to a 4xx are not reported. Thrown
 * errors reach `app.onError`, which reports them itself (`c.error` is set).
 */
export const reportServerErrors =
  (runtime: AnyRuntime, reporter: Reporter = defaultReporter): MiddlewareHandler<HonoEnv> =>
  async (c, next) => {
    let lastFailure: Cause.Cause<unknown> | undefined;
    c.set(
      'runtime',
      trackFailures(runtime, (cause) => (lastFailure = cause)) as HonoEnv['Variables']['runtime']
    );

    await next();

    if (c.res.status < 500 || c.error) return;

    const context = requestContext(
      c.req.method,
      c.req.routePath,
      c.req.path,
      c.res.status,
      c.get('requestId')
    );
    if (lastFailure && !Cause.isInterruptedOnly(lastFailure)) {
      reporter.cause(lastFailure, context);
    } else {
      reporter.error(
        new Error(`${c.req.method} ${c.req.routePath} answered ${c.res.status}`),
        context
      );
    }
  };

/** The route pattern is a tag (few values); the actual path, which carries
 * ids, and the request id are extras. */
export const requestContext = (
  method: string,
  routePath: string,
  path: string,
  status: number,
  requestId: string | undefined
): ReportContext => ({
  tags: { route: `${method} ${routePath}`, status: String(status) },
  extra: { path, requestId }
});

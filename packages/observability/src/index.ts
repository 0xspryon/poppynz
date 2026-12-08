/**
 * Error tracking for the server apps (api, worker): the Sentry SDK pointed at
 * the environment's Rustrak (docs/error-tracking.md).
 *
 * Nothing is sent unless SENTRY_DSN is set; every function here is a no-op
 * before `initErrorTracking` has run, so tests and dev without a DSN are
 * unaffected.
 *
 * Logs: `console.*` calls — including Effect's default logger, which writes
 * through `console` — are forwarded to Rustrak as Sentry logs, besides still
 * going to stdout.
 */
import * as Sentry from '@sentry/bun';
import { Cause, Logger } from 'effect';

export type ReportContext = {
  /** Low-cardinality labels to filter by, e.g. `{ queue: 'provider-search' }`. */
  readonly tags?: Record<string, string>;
  /** Anything else worth seeing on the event. */
  readonly extra?: Record<string, unknown>;
};

const logLevels = ['log', 'info', 'warn', 'error'] as const;

/**
 * Default integrations left out: framework hooks that need the SDK's
 * diagnostics-channel injection (`bun --preload @sentry/bun/import`, Bun
 * 1.4.6+, not yet released; the images run 1.3), and that print a warning at every start
 * without it. They add tracing spans, which Rustrak doesn't use, and
 * automatic framework error capture, which the api (lib/error-reporting.ts)
 * and worker (failed jobs, boot steps) do explicitly. Express is the worker's
 * health and queue UI server; the rest are not used.
 *
 * TEMPORARY: put them back once Bun 1.4.6 is released (steps in
 * docs/error-tracking.md, "Disabled until Bun 1.4.6").
 */
const channelIntegrations = new Set([
  'Express',
  'Fastify',
  'Hapi',
  'Hono',
  'Koa',
  'Nitro',
  'McpServer'
]);

/**
 * Starts the SDK for `service` (tagged on every event). Call it once, before
 * the app does anything else. Returns whether tracking is on.
 *
 * Env: SENTRY_DSN (unset: off), ENVIRONMENT (dev | staging | production) and
 * SENTRY_RELEASE (the image exports the commit hash it was built from).
 */
export const initErrorTracking = (
  service: string,
  env: Record<string, string | undefined> = process.env
): boolean => {
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: env.ENVIRONMENT?.trim() || 'dev',
    release: env.SENTRY_RELEASE?.trim() || undefined,
    initialScope: { tags: { service } },
    // Logs are on by default in SDK v11. Collect no personal or request data:
    // bodies and headers carry KYC and payment details, cookies the session.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false
    },
    integrations: (defaults) => [
      ...defaults.filter((integration) => !channelIntegrations.has(integration.name)),
      Sentry.consoleLoggingIntegration({ levels: [...logLevels] })
    ]
  });

  return true;
};

/** Reports an error (an issue in Rustrak). */
export const reportError = (error: unknown, context: ReportContext = {}): void => {
  Sentry.captureException(error, { tags: context.tags, extra: context.extra });
};

/**
 * Reports an Effect failure. The squashed cause becomes the issue (its stack
 * and message), the full pretty-printed cause rides along as `cause`.
 */
export const reportCause = (cause: Cause.Cause<unknown>, context: ReportContext = {}): void => {
  reportError(Cause.squash(cause), {
    tags: context.tags,
    extra: { ...context.extra, cause: Cause.pretty(cause) }
  });
};

/** Waits for queued events to be sent, e.g. before the process exits. */
export const flushErrorTracking = (timeoutMs = 2_000): Promise<boolean> => Sentry.flush(timeoutMs);

/**
 * Effect's logger, writing each level through its own console method
 * (`console.warn` for Warning, `console.error` for Error and Fatal, ...)
 * instead of `console.log` for all of them, so forwarded logs keep their
 * level. Same logfmt lines on stdout as the default logger. Provide it to a
 * runtime: `ManagedRuntime.make(Layer.merge(AppLive, LeveledConsoleLogger))`.
 */
export const LeveledConsoleLogger = Logger.replace(
  Logger.defaultLogger,
  Logger.withLeveledConsole(Logger.logfmtLogger)
);

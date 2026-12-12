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
 * TEMPORARY, until Bun 1.4.6 is released: default integrations left out.
 *
 * These framework hooks (and with them tracing) hook into their libraries
 * through diagnostics channels, which the SDK can only inject when the app
 * starts with `bun --preload @sentry/bun/import` on Bun 1.4.6 or later. The
 * images run Bun 1.3.14; the newest stable, 1.4.5 (2026-12-08), injects
 * nothing even with the preload (the 1.4.6 canary does). Without injection
 * the SDK prints "[Sentry] No diagnostics-channel injection detected" at
 * every start.
 *
 * Meanwhile: no tracing spans for Hono (api) and Express (the worker's health
 * and queue UI server) requests, and no automatic framework error capture.
 * Errors are still reported: the api reports every 5xx itself
 * (apps/api/src/lib/error-reporting.ts), the worker its failed jobs and boot
 * steps; uncaught exceptions, unhandled rejections and console logs as usual.
 *
 * Once Bun 1.4.6 is out, turn them back on:
 * 1. Bump Bun everywhere it is pinned: BUN_VERSION in
 *    apps/{api,worker,web}/Dockerfile.production, apps/landing/Dockerfile,
 *    Dockerfile.{migrations,seeds}.production; the FROM of
 *    apps/api/Dockerfile.dev and Dockerfile.migrations.dev; `packageManager`
 *    and `@types/bun` in the root package.json.
 * 2. Add @sentry/bun (this package's version) to apps/api and apps/worker:
 *    the preload resolves it from the app's own dependencies.
 * 3. Start both with `bun --preload @sentry/bun/import run src/index.ts`: the
 *    production Dockerfiles' CMD and their `dev` scripts.
 * 4. Delete this set and its filter in `initErrorTracking`, and the
 *    "not Hono/Express" assertions in index.test.ts.
 * 5. Check that the api and worker start without the notice above.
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
 * Reports a condition that needs someone's attention but is not a failure of
 * the code (a setting that disagrees with a published document, say): a
 * warning-level issue in Rustrak. `tags.check` names the condition and is
 * its fingerprint, so repeated reports count up on one issue instead of
 * opening a new one whenever the details in the message or `extra` change.
 */
export const reportProblem = (
  message: string,
  context: ReportContext & { readonly tags: { readonly check: string } }
): void => {
  Sentry.captureMessage(message, {
    level: 'warning',
    tags: context.tags,
    extra: context.extra,
    fingerprint: ['problem', context.tags.check]
  });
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

/** A job run on a cron schedule, watched by a Rustrak cron monitor. */
export type CronMonitor = {
  /** The monitor's slug in Rustrak. Changing it starts a new monitor. */
  readonly slug: string;
  /** The job's cron pattern, exactly as its scheduler runs it. */
  readonly schedule: string;
  /** How long a run may take before Rustrak reports it as timed out. */
  readonly maxRuntimeMinutes: number;
};

/** How late a run may start before Rustrak reports it as missed: a busy
 * one-at-a-time queue or a restarting worker can delay a run a little. */
export const cronCheckinMarginMinutes = 5;

/**
 * Runs `run` as one run of `monitor`: Rustrak gets an "in progress" check-in
 * when it starts and "ok" or "error" when it settles (a failure is rethrown).
 * The first check-in creates the monitor from this schedule, so there is
 * nothing to set up in Rustrak; it then alerts on missed, failed and
 * timed-out runs. Just runs `run` when error tracking is off.
 *
 * `timezone` is the one the schedule is read in: the process's own, which is
 * the one BullMQ fires its schedulers in.
 */
export const withCronMonitor = <A>(
  monitor: CronMonitor,
  run: () => Promise<A>,
  timezone: string = Intl.DateTimeFormat().resolvedOptions().timeZone
): Promise<A> =>
  Sentry.withMonitor(monitor.slug, run, {
    schedule: { type: 'crontab', value: monitor.schedule },
    checkinMargin: cronCheckinMarginMinutes,
    maxRuntime: monitor.maxRuntimeMinutes,
    timezone
  });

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

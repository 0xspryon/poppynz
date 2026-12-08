/**
 * Error tracking for the web app: the Sentry SDK pointed at the environment's
 * Rustrak (docs/error-tracking.md). hooks.server.ts and hooks.client.ts start
 * it with these options; it stays off without a DSN.
 */

type Env = Record<string, string | undefined>;

export type ErrorTrackingSide = 'server' | 'browser';

/**
 * The SDK options for one side, or null when its DSN is unset.
 *
 * - server: SENTRY_DSN, ENVIRONMENT, SENTRY_RELEASE (the image exports the
 *   commit hash it was built from).
 * - browser: PUBLIC_SENTRY_DSN, PUBLIC_SENTRY_ENVIRONMENT,
 *   PUBLIC_SENTRY_RELEASE (the image exports the last two from the
 *   server's values).
 */
export const errorTrackingOptions = (side: ErrorTrackingSide, env: Env) => {
	const read = (name: string) =>
		env[side === 'browser' ? `PUBLIC_${name}` : name]?.trim() || undefined;

	const dsn = read('SENTRY_DSN');
	if (!dsn) return null;

	return {
		dsn,
		environment:
			(side === 'browser' ? read('SENTRY_ENVIRONMENT') : env.ENVIRONMENT?.trim()) || 'dev',
		release: read('SENTRY_RELEASE'),
		initialScope: { tags: { service: side === 'browser' ? 'web-browser' : 'web' } },
		// No personal or request data: forms carry KYC and payment details,
		// cookies the session.
		dataCollection: {
			userInfo: false,
			cookies: false,
			httpHeaders: false,
			httpBodies: [],
			urlQueryParams: false
		},
		// Which console calls become logs in Rustrak: all of them on the server
		// (they also go to stdout), only problems from browsers.
		logLevels:
			side === 'browser'
				? (['warn', 'error'] as Array<'warn' | 'error'>)
				: (['log', 'info', 'warn', 'error'] as Array<'log' | 'info' | 'warn' | 'error'>)
	};
};

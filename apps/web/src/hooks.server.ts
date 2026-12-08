import type { Handle, HandleServerError } from '@sveltejs/kit';
import { sequence } from '@sveltejs/kit/hooks';
import { env } from '$env/dynamic/private';
import * as Sentry from '@sentry/sveltekit';
import { paraglideMiddleware } from '$lib/paraglide/server';
import { getTextDirection } from '$lib/paraglide/runtime';
import { errorTrackingOptions } from '$lib/error-tracking';

// Error tracking (lib/error-tracking.ts); off without SENTRY_DSN.
const tracking = errorTrackingOptions('server', env);
if (tracking) {
	const { logLevels, ...options } = tracking;
	Sentry.init({
		...options,
		integrations: [Sentry.consoleLoggingIntegration({ levels: logLevels })]
	});
}

/**
 * Resolves the request's locale (PARAGLIDE_LOCALE cookie, then
 * Accept-Language, then English) and renders the page in it. Paraglide keeps
 * the locale in AsyncLocalStorage, so concurrent requests never share one.
 */
const localize: Handle = ({ event, resolve }) =>
	paraglideMiddleware(event.request, ({ request, locale }) =>
		resolve(
			{ ...event, request },
			{
				transformPageChunk: ({ html }) =>
					html
						.replace('%paraglide.lang%', locale)
						.replace('%paraglide.dir%', getTextDirection(locale))
			}
		)
	);

// Sentry's handle only when tracking is on: without a DSN the hook is the
// locale handle alone, as before.
export const handle: Handle = tracking ? sequence(Sentry.sentryHandle(), localize) : localize;

/** Unexpected errors in load functions and endpoints: reported, then
 * SvelteKit's default error page. */
export const handleError: HandleServerError = Sentry.handleErrorWithSentry();

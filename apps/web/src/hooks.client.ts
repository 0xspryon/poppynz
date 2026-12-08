import type { HandleClientError } from '@sveltejs/kit';
import { env } from '$env/dynamic/public';
import * as Sentry from '@sentry/sveltekit';
import { errorTrackingOptions } from '$lib/error-tracking';
import { baseLocale, overwriteGetLocale, toLocale } from '$lib/paraglide/runtime';

// The server already negotiated the locale (cookie, then Accept-Language)
// and stamped it on <html lang>. The client reads it back rather than
// re-negotiating from navigator.languages, so hydration always renders the
// same language as the server. Switching locale writes the cookie and
// reloads, which re-renders the document server-side in the new locale.
overwriteGetLocale(() => toLocale(document.documentElement.lang) ?? baseLocale);

// Error tracking (lib/error-tracking.ts); off without PUBLIC_SENTRY_DSN.
const tracking = errorTrackingOptions('browser', env);
if (tracking) {
	const { logLevels, ...options } = tracking;
	Sentry.init({
		...options,
		integrations: [Sentry.consoleLoggingIntegration({ levels: logLevels })]
	});
}

/** Unexpected errors while navigating or in universal load functions. */
export const handleError: HandleClientError = Sentry.handleErrorWithSentry();

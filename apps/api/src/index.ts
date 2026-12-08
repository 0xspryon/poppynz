// First: starts error tracking before anything else loads.
import './instrument';
import { Hono } from 'hono';
import { reportError } from '@repo/observability';
import { languageDetector } from 'hono/language';
import type { BaseAppEnv, AppRuntime } from './app-env';
import type { ManagedRuntime } from 'effect';
import { auth } from './lib/auth';
import { resolveUiOrigin } from './lib/ui-origin';
import { appRoutes } from './routes/app/index';
import { credibledWebhookRoute } from './routes/webhooks/credibled';
import { resendWebhookRoute } from './routes/webhooks/resend';
import { stripeWebhookRoute } from './routes/webhooks/stripe';
import { requestId } from 'hono/request-id';
import { makeAppRuntime } from './managed-runtime';
import { LOCALE_COOKIE_NAME, validLanguages } from './lib/constants';
import { ensureInitialAppState } from './startup';
import { API_BASE_PATH } from './hc';
import { reportServerErrors, requestContext } from './lib/error-reporting';

export const createApp = (
  runtime: AppRuntime | ManagedRuntime.ManagedRuntime<any, never> = makeAppRuntime()
) => {
  const app = new Hono<BaseAppEnv>()
    .use('*', requestId())
    // Sets the request's runtime, and reports the request to error tracking
    // when it ends in a 5xx (lib/error-reporting.ts).
    .use('*', reportServerErrors(runtime as AppRuntime))
    .use(
      '*',
      // The web app's language toggle stores the choice in Paraglide's
      // cookie; the api shares the origin, so it reads the same cookie, then
      // Accept-Language, then English.
      languageDetector({
        supportedLanguages: [...validLanguages],
        fallbackLanguage: 'en',
        order: ['cookie', 'header'],
        lookupCookie: LOCALE_COOKIE_NAME,
        caches: false
      })
    )

    // Under the API prefix so the reverse proxy forwards it like every other
    // API path; the container healthcheck and any uptime probe hit the same URL.
    .get(`${API_BASE_PATH}/health`, (c) => {
      return c.text('Up!');
    })

    // Sign-in links mailed before the switch to codes: send them to the
    // sign-in page, which says links are retired, instead of a bare 404.
    .get('/api/auth/magic-link/verify', (c) =>
      c.redirect(`${resolveUiOrigin(c.req.raw.headers)}/auth/sign-in?link=retired`)
    )
    .all('/api/auth/*', (c) => auth.handler(c.req.raw))
    // Public ingress — deliberately OUTSIDE the app router and its session
    // middleware. Authenticity comes from the HMAC signature alone, and the
    // audience comes from the path because Credibled's payload identifies
    // neither the account nor the role.
    .route('/webhooks/credibled', credibledWebhookRoute)
    // Same posture for Stripe: the signature over the raw body is the only
    // authentication, and the handler re-fetches every object it acts on.
    .route('/webhooks/stripe', stripeWebhookRoute)
    // Bounces and spam complaints; signed the same way.
    .route('/webhooks/resend', resendWebhookRoute)
    .route(API_BASE_PATH, appRoutes)

    .onError((error, c) => {
      console.error(error);
      reportError(
        error,
        requestContext(c.req.method, c.req.routePath, c.req.path, 500, c.get('requestId'))
      );

      return c.json(
        {
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Unexpected server error.'
          }
        },
        500
      );
    });

  return app;
};

/** Route types for the Hono RPC client (`hc<AppType>`) — import type-only from clients. */
export type AppType = ReturnType<typeof createApp>;

const runtime = makeAppRuntime();

if (process.env.NODE_ENV !== 'test') {
  await runtime.runPromise(ensureInitialAppState);
}

const app = createApp(runtime);

export default {
  fetch: app.fetch,
  // Bun's default idleTimeout (10s) closes connections with no traffic —
  // including SSE notification streams sitting between heartbeats. Keep it
  // comfortably above the stream's heartbeat interval.
  idleTimeout: 120
};

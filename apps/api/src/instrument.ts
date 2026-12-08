// Imported first by index.ts: error tracking must be on before the rest of
// the app loads (docs/error-tracking.md). Off unless SENTRY_DSN is set.
import { initErrorTracking } from '@repo/observability';

initErrorTracking('api');

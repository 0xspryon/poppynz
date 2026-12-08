import { describe, expect, it } from 'vitest';
import { errorTrackingOptions } from './error-tracking';

describe('errorTrackingOptions', () => {
	it('is off without a DSN for that side', () => {
		expect(errorTrackingOptions('server', {})).toBeNull();
		expect(errorTrackingOptions('server', { SENTRY_DSN: ' ' })).toBeNull();
		// The server DSN is private: the browser only reads the PUBLIC_ one.
		expect(errorTrackingOptions('browser', { SENTRY_DSN: 'https://k@e.test/1' })).toBeNull();
	});

	it('reads the server env and forwards every console level', () => {
		expect(
			errorTrackingOptions('server', {
				SENTRY_DSN: 'https://k@errors.test/3',
				ENVIRONMENT: 'staging',
				SENTRY_RELEASE: 'abc123'
			})
		).toMatchObject({
			dsn: 'https://k@errors.test/3',
			environment: 'staging',
			release: 'abc123',
			initialScope: { tags: { service: 'web' } },
			dataCollection: { cookies: false, httpBodies: [] },
			logLevels: ['log', 'info', 'warn', 'error']
		});
	});

	it('reads the PUBLIC_ env in the browser and forwards only warnings and errors', () => {
		expect(
			errorTrackingOptions('browser', {
				PUBLIC_SENTRY_DSN: 'https://k@errors.test/4',
				PUBLIC_SENTRY_ENVIRONMENT: 'staging',
				PUBLIC_SENTRY_RELEASE: 'abc123'
			})
		).toMatchObject({
			dsn: 'https://k@errors.test/4',
			environment: 'staging',
			release: 'abc123',
			initialScope: { tags: { service: 'web-browser' } },
			logLevels: ['warn', 'error']
		});
	});

	it('defaults the environment to dev and leaves an unknown release unset', () => {
		const options = errorTrackingOptions('server', { SENTRY_DSN: 'https://k@errors.test/3' });
		expect(options?.environment).toBe('dev');
		expect(options?.release).toBeUndefined();
	});
});

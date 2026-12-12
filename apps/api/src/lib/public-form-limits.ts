/**
 * Rate limits of the public forms (the gift form and the daycare waitlist).
 * Nobody signs in to use them, so each is limited by the email address typed
 * into it and across the whole site. The repos count and store under one
 * lock; this says what the limits are.
 */
import type { SubmissionLimit, SubmissionLimits } from '@repo/db';

/** One email address: this many submissions per window. */
export const EMAIL_LIMIT = 2;
export const EMAIL_WINDOW_SECONDS = 120;
/** The whole site: the form's own cap (GIFT_PLEDGE_CAP, DAYCARE_WAITLIST_CAP
 * in @repo/env) per this window. */
export const SITE_WINDOW_SECONDS = 60;

export const publicFormLimits = (now: Date, sitePerMinute: number): SubmissionLimits => ({
  email: { max: EMAIL_LIMIT, since: new Date(now.getTime() - EMAIL_WINDOW_SECONDS * 1000) },
  site: { max: sitePerMinute, since: new Date(now.getTime() - SITE_WINDOW_SECONDS * 1000) }
});

/** What Retry-After says: by then the limit's whole window has passed. */
export const retryAfterSeconds = (limit: SubmissionLimit) =>
  limit === 'email' ? EMAIL_WINDOW_SECONDS : SITE_WINDOW_SECONDS;

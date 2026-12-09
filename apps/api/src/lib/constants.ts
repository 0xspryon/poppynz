export const validRoles = ['service-provider', 'family'] as const;
export const validApprovalRequestStatuses = ['submitted', 'approved', 'rejected'] as const;
export const validKycDocumentStatuses = ['submitted', 'approved', 'rejected'] as const;
export const validLanguages = ['en', 'fr'] as const;
/** Paraglide's locale cookie, written by the web app's EN/FR toggle. */
export const LOCALE_COOKIE_NAME = 'PARAGLIDE_LOCALE';
/** Outlives the 15-minute sign-in code, so a new account entered late still
 * gets its role and profile. */
export const signupIntentTtlMs = 30 * 60 * 1000;
export const referralInviteTtlMs = 14 * 24 * 60 * 60 * 1000;

/** Vouches a helper applicant is encouraged (not required) to collect. */
export const RECOMMENDED_VOUCHES = 2;
export { vouchRequestTtlMs } from '@repo/onboarding/vouches';

/** POST /vouches rate limit, per applicant: open (pending, unexpired)
 * requests at once, and requests created in a rolling window. */
export const VOUCH_MAX_OPEN_REQUESTS = 5;
export const VOUCH_MAX_REQUESTS_PER_WINDOW = 10;
export const vouchRequestWindowMs = 24 * 60 * 60 * 1000;

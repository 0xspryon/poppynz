/**
 * Sign-in by emailed code (better-auth's emailOTP plugin), shared by the
 * auth instance and its tests.
 *
 * Codes, not links: a link that signs in when opened is used up by mail
 * scanners (Outlook Safe Links and similar) before the person clicks it. A
 * code is only spent when someone submits it.
 */

/** How long an emailed sign-in code stays valid. */
export const SIGN_IN_CODE_TTL_SECONDS = 15 * 60;

/** The confirm link in the sign-in mail: the UI's code page with the email
 * and code in the fragment. Browsers never send a fragment to a server, so
 * neither scanners nor access logs see the code, and the page still needs a
 * click before anything is spent. */
export const signInCodeLink = (uiOrigin: string, email: string, code: string) =>
  `${uiOrigin}/auth/check-email#${new URLSearchParams({ email, code }).toString()}`;

/** emailOTP settings apart from the mail sender. */
export const signInCodeOptions = {
  expiresIn: SIGN_IN_CODE_TTL_SECONDS,
  // Three wrong guesses spend the code; the person asks for a new one.
  allowedAttempts: 3,
  storeOTP: 'hashed',
  // A resend issues a fresh code and only the newest one is accepted.
  resendStrategy: 'rotate'
} as const;

/**
 * Over HTTP, codes are only sent and checked through our own routes
 * (/api/v1/auth/sign-in, sign-up and verify-code), which check the account
 * and sign-up intent first. better-auth's own email-OTP endpoints stay
 * reachable for server-side `auth.api` calls only; there are no passwords
 * to reset and no other OTP flows.
 */
export const disabledAuthPaths = [
  '/email-otp/send-verification-otp',
  '/email-otp/check-verification-otp',
  '/email-otp/verify-email',
  '/sign-in/email-otp',
  '/email-otp/request-password-reset',
  '/forget-password/email-otp',
  '/email-otp/reset-password',
  '/email-otp/request-email-change',
  '/email-otp/change-email'
];

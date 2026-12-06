import type { SessionRole } from './profile';
import { browser } from '$app/environment';
import { apiClient, call, type ApiResult, type ErrorsOf } from './client';

export type Role = 'family' | 'service-provider';
export type AuthIntent = 'sign-up' | 'sign-in';

export interface PendingAuth {
	email: string;
	role: Role | null;
	intent: AuthIntent;
	sentAt: number;
}

const signUpEndpoint = apiClient.auth['sign-up'].$post;
const signInEndpoint = apiClient.auth['sign-in'].$post;
const verifyCodeEndpoint = apiClient.auth['verify-code'].$post;

export type SignUpCodeError = ErrorsOf<typeof signUpEndpoint>;
export type SignInCodeError = ErrorsOf<typeof signInEndpoint>;
export type ResendCodeError = SignUpCodeError | SignInCodeError;
export type VerifyCodeError = ErrorsOf<typeof verifyCodeEndpoint>;

const STORAGE_KEY = 'poppynz:pending-auth';

export function getPendingAuth(): PendingAuth | null {
	if (!browser) return null;
	const raw = sessionStorage.getItem(STORAGE_KEY);
	if (!raw) return null;
	try {
		return JSON.parse(raw) as PendingAuth;
	} catch {
		return null;
	}
}

function savePendingAuth(partial: Omit<PendingAuth, 'sentAt'>): PendingAuth {
	const pending: PendingAuth = { ...partial, sentAt: Date.now() };
	if (browser) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending));
	return pending;
}

export function clearPendingAuth(): void {
	if (!browser) return;
	sessionStorage.removeItem(STORAGE_KEY);
}

export async function requestSignUpCode(input: {
	email: string;
	role: Role;
}): Promise<ApiResult<PendingAuth, SignUpCodeError>> {
	const result = await call(signUpEndpoint({ json: input }));
	if (!result.ok) return result;
	return {
		ok: true,
		data: savePendingAuth({ email: input.email, role: input.role, intent: 'sign-up' })
	};
}

export async function requestSignInCode(input: {
	email: string;
}): Promise<ApiResult<PendingAuth, SignInCodeError>> {
	const result = await call(signInEndpoint({ json: input }));
	if (!result.ok) return result;
	return {
		ok: true,
		data: savePendingAuth({ email: input.email, role: null, intent: 'sign-in' })
	};
}

/**
 * Sends a fresh code, which cancels the previous one. Resends the pending
 * sign-up or sign-in when there is one; with only an email (the page was
 * opened from the mail's link in another tab) it sends a sign-in code.
 * Resolves null when there is no email to send to.
 */
export async function resendSignInCode(
	email?: string
): Promise<ApiResult<PendingAuth, ResendCodeError> | null> {
	const pending = getPendingAuth();
	if (pending && (!email || pending.email === email)) {
		return pending.intent === 'sign-up' && pending.role
			? requestSignUpCode({ email: pending.email, role: pending.role })
			: requestSignInCode({ email: pending.email });
	}
	return email ? requestSignInCode({ email }) : null;
}

/**
 * Checks an emailed code. On success the API has set the session cookie;
 * the fresh session (and its role, for the landing) comes back with it.
 */
export async function verifyCode(input: {
	email: string;
	code: string;
}): Promise<ApiResult<{ role: SessionRole | null }, VerifyCodeError>> {
	const result = await call(verifyCodeEndpoint({ json: input }));
	if (!result.ok) return result;
	const { fetchSession } = await import('./profile');
	const session = await fetchSession();
	clearPendingAuth();
	return { ok: true, data: { role: session?.role ?? null } };
}

export async function signOut(): Promise<void> {
	if (!browser) return;
	try {
		await fetch('/api/auth/sign-out', {
			method: 'POST',
			credentials: 'same-origin',
			headers: { 'content-type': 'application/json' },
			body: '{}'
		});
	} catch {
		// The server session may outlive a failed request; the local session
		// still ends so the UI signs out either way.
	}
	const { endSession } = await import('./profile');
	endSession();
}

const devSignInCodeEndpoint = apiClient.auth.dev['sign-in-code'].$get;

/** Dev only (UAT #32, B10): the latest real code sent to `email`, for the
 * check-email page's mock inbox. The API answers 404 outside dev. */
export async function getDevSignInCode(email: string) {
	return call(devSignInCodeEndpoint({ query: { email } } as never));
}

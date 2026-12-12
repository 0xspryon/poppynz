/** The service someone chose on poppynz.com before signing up (Kay,
 * 2026-12-11): `?service=respite` on the sign-up page is kept on this browser
 * and picked up by the family search, or the helper's services page. Never a
 * health detail: only which service page they came from. */
import { browser } from '$app/environment';

const KEY = 'poppynz.service-intent';

export function rememberServiceIntent(params: URLSearchParams) {
	if (browser && params.get('service') === 'respite') localStorage.setItem(KEY, 'respite');
}

/** Whether respite care was chosen; cleared once used. */
export function takeRespiteIntent(): boolean {
	if (!browser || localStorage.getItem(KEY) !== 'respite') return false;
	localStorage.removeItem(KEY);
	return true;
}

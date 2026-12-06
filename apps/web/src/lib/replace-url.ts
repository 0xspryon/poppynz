import { replaceState } from '$app/navigation';

/**
 * Swaps the address bar URL (dropping a query or fragment) without a
 * navigation. Safe to call from `onMount` on a fresh page load: SvelteKit's
 * router only finishes starting after hydration (and refuses `replaceState`
 * until then), so the swap waits for the next task. Callers pass a path
 * already built with `resolve()`.
 */
export const replaceUrlWhenReady = (url: string): void => {
	// eslint-disable-next-line svelte/no-navigation-without-resolve -- resolved by the caller
	setTimeout(() => replaceState(url, {}), 0);
};

import type { Reroute } from '@sveltejs/kit/hooks';
import { deLocalizeUrl } from '#lib/paraglide/runtime.js';

// /fr/pour-les-familles renders the /for-families route (in French); see src/lib/site.ts.
export const reroute: Reroute = (request) => deLocalizeUrl(request.url).pathname;

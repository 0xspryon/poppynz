import { getLocale, localizeHref } from '#lib/paraglide/runtime.js';
import type { Lang, Localized } from './content/types';

/** The language of the page being rendered (from its URL: /fr/... is French). */
export const lang = (): Lang => getLocale();

/** Picks the current language's copy from a `{ en, fr }` content object. */
export const pick = <T>(content: Localized<T>): T => content[lang()];

/** The same page in the other language, e.g. /for-families -> /fr/pour-les-familles. */
export const switchHref = (pathname: string, to: Lang): string => localizeHref(pathname, { locale: to });

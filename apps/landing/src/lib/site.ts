/**
 * The site map in both languages. English lives at the root, French under /fr with French slugs
 * (/for-families <-> /fr/pour-les-familles). The SvelteKit routes are the English paths; Paraglide's
 * `urlPatterns` (built below and passed to its vite plugin) translate between the two, and the
 * `reroute` hook in src/hooks.ts sends every French URL to its English route.
 *
 * Keep this module free of SvelteKit and Paraglide imports: vite.config.ts loads it.
 */
import { BLOG_POSTS, BLOG_SLUGS, type BlogPostKey } from './content/blog-slugs.ts';
import type { Lang, Localized } from './content/types.ts';

export type PageKey =
	| 'home'
	| 'families'
	| 'helpers'
	| 'safety'
	| 'daycare'
	| 'respite'
	| 'gift'
	| 'blog'
	| 'privacy'
	| 'terms'
	| 'agreement';

export const PAGES: Record<PageKey, { slug: Localized<string>; title: Localized<string> }> = {
	home: { slug: { en: '', fr: '' }, title: { en: 'Home', fr: 'Accueil' } },
	families: {
		slug: { en: 'for-families', fr: 'pour-les-familles' },
		title: { en: 'For families', fr: 'Pour les familles' }
	},
	helpers: {
		slug: { en: 'for-helpers', fr: 'pour-les-aides' },
		title: { en: 'For helpers', fr: 'Pour les aides' }
	},
	safety: {
		slug: { en: 'safety-and-trust', fr: 'securite-et-confiance' },
		title: { en: 'Safety & trust', fr: 'Sécurité et confiance' }
	},
	daycare: {
		slug: { en: 'daycare-matching', fr: 'jumelage-garderie' },
		title: { en: 'Daycare waitlist', fr: 'Liste d\'attente garderie' }
	},
	respite: {
		slug: { en: 'respite-care', fr: 'soins-de-repit' },
		title: { en: 'Respite care', fr: 'Soins de répit' }
	},
	gift: {
		slug: { en: 'gift-of-help', fr: 'offrir-de-l-aide' },
		title: { en: 'Give the Gift of Help', fr: 'Offrir un coup de main' }
	},
	blog: { slug: { en: 'blog', fr: 'blogue' }, title: { en: 'Blog', fr: 'Blogue' } },
	privacy: {
		slug: { en: 'privacy-policy', fr: 'politique-de-confidentialite' },
		title: { en: 'Privacy Policy', fr: 'Politique de confidentialité' }
	},
	terms: {
		slug: { en: 'terms-of-service', fr: 'conditions-d-utilisation' },
		title: { en: 'Terms of Service', fr: 'Conditions d’utilisation' }
	},
	agreement: {
		slug: { en: 'service-agreement', fr: 'entente-de-service' },
		title: { en: 'Service Agreement', fr: 'Entente de service' }
	}
};

/**
 * Links into the app go through Caddy's `/app` -> app.<host> redirect, so one build serves every
 * environment (staging.poppynz.com/app/... -> app.staging.poppynz.com/...).
 */
export const APP = { signUp: '/app/auth/sign-up', signIn: '/app/auth/sign-in' };

/** Sign-up from the respite page: the app keeps the choice and opens the respite search (families)
 * or the respite offer (helpers) afterwards. */
export const RESPITE_SIGN_UP = {
	family: `${APP.signUp}?role=family&service=respite`,
	helper: `${APP.signUp}?role=service-provider&service=respite`
};

export const SUPPORT_EMAIL = 'support@poppynz.com';

const prefix = (lang: Lang) => (lang === 'en' ? '' : '/fr');

/** The public URL of a page, e.g. pageUrl('families', 'fr') === '/fr/pour-les-familles'. */
type Path = `/${string}`;

export function pageUrl(key: PageKey, lang: Lang): Path {
	const slug = PAGES[key].slug[lang];
	return slug ? `${prefix(lang)}/${slug}` : lang === 'en' ? '/' : '/fr';
}

/** The public URL of an article, e.g. blogUrl('hourly-rate', 'fr') === '/fr/blogue/fixer-son-tarif-horaire'. */
export function blogUrl(key: BlogPostKey, lang: Lang): Path {
	return `${pageUrl('blog', lang)}/${BLOG_SLUGS[key][lang]}`;
}

/** Every public URL of the site in both languages: the prerender entry points. */
export function allUrls(): Path[] {
	const langs: Lang[] = ['en', 'fr'];
	return langs.flatMap((lang) => [
		...(Object.keys(PAGES) as PageKey[]).map((key) => pageUrl(key, lang)),
		...BLOG_POSTS.map((key) => blogUrl(key, lang)),
		`${prefix(lang)}/404` as const
	]);
}

type UrlPattern = { pattern: string; localized: Array<[Lang, string]> };

/**
 * Paraglide's URL patterns. Paraglide uses the first pattern that matches, and within a pattern
 * the first localized form that matches, so literal paths come before the catch-all and the /fr
 * form before the English one.
 */
export function urlPatterns(): UrlPattern[] {
	const literal = (en: string, fr: string): UrlPattern => ({
		pattern: en,
		localized: [
			['fr', fr],
			['en', en]
		]
	});
	return [
		literal('/', '/fr'),
		...(Object.keys(PAGES) as PageKey[])
			.filter((key) => key !== 'home')
			.map((key) => literal(pageUrl(key, 'en'), pageUrl(key, 'fr'))),
		...BLOG_POSTS.map((key) => literal(blogUrl(key, 'en'), blogUrl(key, 'fr'))),
		{
			pattern: '/:path(.*)?',
			localized: [
				['fr', '/fr/:path(.*)?'],
				['en', '/:path(.*)?']
			]
		}
	];
}

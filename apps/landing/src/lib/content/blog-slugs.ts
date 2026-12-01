import type { Localized } from './types';

/** The eight articles, newest first. Kept apart from blog.ts so vite.config.ts can build the URL patterns cheaply. */
export const BLOG_POSTS = [
	'vulnerable-sector-check',
	'hourly-rate',
	'tuesday-check-in',
	'put-it-in-writing',
	'reading-a-helper-profile',
	'why-families-get-verified',
	'daycare-matching',
	'born-from-a-need'
] as const;
export type BlogPostKey = (typeof BLOG_POSTS)[number];

/** Each article's URL slug per language. */
export const BLOG_SLUGS: Record<BlogPostKey, Localized<string>> = {
	'vulnerable-sector-check': { en: 'vulnerable-sector-check', fr: 'verification-du-secteur-vulnerable' },
	'hourly-rate': { en: 'hourly-rate', fr: 'fixer-son-tarif-horaire' },
	'tuesday-check-in': { en: 'tuesday-check-in', fr: 'la-visite-du-mardi' },
	'put-it-in-writing': { en: 'put-it-in-writing', fr: 'le-mettre-par-ecrit' },
	'reading-a-helper-profile': { en: 'reading-a-helper-profile', fr: 'lire-un-profil-d-aide-familiale' },
	'why-families-get-verified': { en: 'why-families-get-verified', fr: 'pourquoi-les-familles-sont-verifiees' },
	'daycare-matching': { en: 'daycare-matching', fr: 'jumelage-garderie-sans-frais' },
	'born-from-a-need': { en: 'born-from-a-need', fr: 'nee-d-un-besoin' }
};

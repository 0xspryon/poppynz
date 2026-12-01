import { describe, expect, it } from 'vitest';
import { deLocalizeHref, localizeHref } from '#lib/paraglide/runtime.js';
import { BLOG_POSTS } from './content/blog-slugs.ts';
import { allUrls, blogUrl, pageUrl, PAGES, type PageKey } from './site.ts';

const keys = Object.keys(PAGES) as PageKey[];

describe('site URLs', () => {
	it('puts English at the root and French under /fr with French slugs', () => {
		expect(pageUrl('home', 'en')).toBe('/');
		expect(pageUrl('home', 'fr')).toBe('/fr');
		expect(pageUrl('families', 'en')).toBe('/for-families');
		expect(pageUrl('families', 'fr')).toBe('/fr/pour-les-familles');
		expect(blogUrl('hourly-rate', 'fr')).toBe('/fr/blogue/fixer-son-tarif-horaire');
	});

	it('lists every page and article once per language, plus both 404 pages', () => {
		const urls = allUrls();
		expect(new Set(urls).size).toBe(urls.length);
		expect(urls).toHaveLength(2 * (keys.length + BLOG_POSTS.length + 1));
		expect(urls).toContain('/404');
		expect(urls).toContain('/fr/404');
	});
});

describe('Paraglide URL patterns', () => {
	const pairs: [string, string][] = [
		...keys.map((key): [string, string] => [pageUrl(key, 'en'), pageUrl(key, 'fr')]),
		...BLOG_POSTS.map((key): [string, string] => [blogUrl(key, 'en'), blogUrl(key, 'fr')]),
		['/404', '/fr/404']
	];

	it.each(pairs)('%s <-> %s', (en, fr) => {
		expect(localizeHref(en, { locale: 'fr' })).toBe(fr);
		expect(localizeHref(fr, { locale: 'en' })).toBe(en);
		// The reroute hook renders a French URL with its English route.
		expect(deLocalizeHref(fr)).toBe(en);
		expect(deLocalizeHref(en)).toBe(en);
	});
});

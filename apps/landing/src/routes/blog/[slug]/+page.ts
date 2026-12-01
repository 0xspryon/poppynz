import { error } from '@sveltejs/kit';
import { BLOG_POSTS, BLOG_SLUGS } from '#lib/content/blog-slugs.ts';
import type { EntryGenerator, PageLoad } from './$types';

// The route is the English URL; Paraglide reroutes /fr/blogue/<french-slug> onto it, so the
// param is always the English slug. The page renders the current language from it.
export const entries: EntryGenerator = () => BLOG_POSTS.map((key) => ({ slug: BLOG_SLUGS[key].en }));

export const load: PageLoad = ({ params }) => {
	const key = BLOG_POSTS.find((k) => BLOG_SLUGS[k].en === params.slug);
	if (!key) error(404, 'Not found');
	return { key };
};

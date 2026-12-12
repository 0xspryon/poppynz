<script lang="ts">
	import '#lib/styles/site.css';
	import { page } from '$app/state';
	import ContactDialog from '#lib/components/ContactDialog.svelte';
	import Footer from '#lib/components/Footer.svelte';
	import Header from '#lib/components/Header.svelte';
	import type { PageKey } from '#lib/site.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	/** Which nav entry each route highlights. */
	const ACTIVE: Record<string, PageKey> = {
		'/for-families': 'families',
		'/for-helpers': 'helpers',
		'/safety-and-trust': 'safety',
		'/daycare-matching': 'daycare',
		'/respite-care': 'respite',
		'/gift-of-help': 'gift',
		'/blog': 'blog',
		'/blog/[slug]': 'blog'
	};
	const active = $derived(page.route.id ? ACTIVE[page.route.id] : undefined);
	// The 404 page is a bare card, like the old static site's.
	const bare = $derived(page.route.id === '/404' || page.status === 404);
</script>

<div class="site">
	{#if !bare}<Header {active} />{/if}
	{@render children()}
	{#if !bare}<Footer />{/if}
</div>
<ContactDialog />

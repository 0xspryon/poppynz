<script lang="ts">
	/** The frame of the public gift pages: no sign-in, never indexed, and the
	 * private link never sent on as a referrer. */
	import type { Snippet } from 'svelte';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import LangToggle from '$lib/components/LangToggle.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';

	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="robots" content="noindex" />
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<main class="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-gutter py-9 print:py-0">
	<div class="flex items-center justify-between print:hidden">
		<BrandMark />
		<LangToggle />
	</div>
	{@render children()}
</main>

<ToastHost />

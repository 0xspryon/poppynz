<script lang="ts">
	import { page } from '$app/state';
	import { lang, switchHref } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import type { Lang } from '#lib/content/types.ts';

	const langs: { code: Lang; label: string; name: () => string }[] = [
		{ code: 'en', label: 'EN', name: m.lang_switch_to_en },
		{ code: 'fr', label: 'FR', name: m.lang_switch_to_fr }
	];
</script>

<!-- Full page loads (data-sveltekit-reload): the whole page changes language, and Caddy sees the
     same-site Referer, so it never bounces a visitor who picked English back to /fr. -->
<div class="lang" role="group" aria-label={m.lang_switch_label()}>
	{#each langs as l (l.code)}
		{#if l.code === lang()}
			<span class="on" aria-current="true" title={l.name()}>{l.label}</span>
		{:else}
			<a
				href={switchHref(page.url.pathname, l.code)}
				hreflang={l.code}
				lang={l.code}
				title={l.name()}
				data-sveltekit-reload>{l.label}</a
			>
		{/if}
	{/each}
</div>

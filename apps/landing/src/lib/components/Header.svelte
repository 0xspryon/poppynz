<script lang="ts">
	import { HEADER } from '#lib/content/header.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { APP, pageUrl, type PageKey } from '#lib/site.ts';
	import { m } from '#lib/paraglide/messages.js';
	import LangSwitch from './LangSwitch.svelte';

	/** The nav entry to highlight. */
	let { active }: { active?: PageKey } = $props();

	const c = $derived(pick(HEADER));
</script>

<header class="hdr">
	<a href={pageUrl('home', lang())} class="brand" aria-label={m.home_label()}
		><img src="/assets/logo-mark.svg" alt="" />{c.brand}</a
	>
	<nav>
		{#each c.nav as item (item.page)}
			<a
				href={pageUrl(item.page, lang())}
				class={{ active: active === item.page }}
				aria-current={active === item.page ? 'page' : undefined}
				>{item.label}{#if item.badge}<span class="badge-new">{item.badge}</span>{/if}</a
			>
		{/each}
	</nav>
	<div class="hdr-actions">
		<LangSwitch />
		<a href={APP.signIn} class="signin">{c.signIn}</a>
		<a href={APP.signUp} class="getstarted">{c.getStarted}</a>
	</div>
</header>

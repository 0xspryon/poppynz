<script lang="ts">
	import { HEADER } from '#lib/content/header.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { APP, pageUrl, type PageKey } from '#lib/site.ts';
	import { m } from '#lib/paraglide/messages.js';
	import LangSwitch from './LangSwitch.svelte';

	/** The nav entry to highlight. */
	let { active }: { active?: PageKey } = $props();

	const c = $derived(pick(HEADER));

	/** Phones only: the links sit behind a menu button, so the sticky header stays one row. */
	let open = $state(false);
</script>

<header class="hdr">
	<a href={pageUrl('home', lang())} class="brand" aria-label={m.home_label()}
		><img src="/assets/logo-mark.svg" alt="" />{c.brand}</a
	>
	<button
		type="button"
		class="menu-btn"
		aria-label={m.menu_label()}
		aria-expanded={open}
		aria-controls="site-nav"
		onclick={() => (open = !open)}><i class={['las', open ? 'la-times' : 'la-bars']} aria-hidden="true"></i></button
	>
	<nav id="site-nav" class={{ open }}>
		{#each c.nav as item (item.page + (item.hash ?? ''))}
			<a
				href={item.hash ? `${pageUrl(item.page, lang())}#${item.hash}` : pageUrl(item.page, lang())}
				class={{ active: !item.hash && active === item.page, club: item.hash === 'eight-arms-club', gift: item.page === 'gift' }}
				onclick={() => (open = false)}
				aria-current={!item.hash && active === item.page ? 'page' : undefined}
				>{#if item.page === 'gift'}<i class="las la-gift" aria-hidden="true"></i>{/if}{item.label}{#if item.badge}<span class="badge-new">{item.badge}</span>{/if}</a
			>
		{/each}
	</nav>
	<div class="hdr-actions">
		<LangSwitch />
		<a href={APP.signIn} class="signin">{c.signIn}</a>
		<a href={APP.signUp} class="getstarted">{c.getStarted}</a>
	</div>
</header>

<script lang="ts">
	import { FOOTER } from '#lib/content/footer.ts';
	import { contact } from '#lib/contact.svelte.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { pageUrl } from '#lib/site.ts';
	import LangSwitch from './LangSwitch.svelte';

	const c = $derived(pick(FOOTER));
</script>

<footer class="ftr">
	<div class="ftr-grid">
		<div class="ftr-brand">
			<a href={pageUrl('home', lang())} class="brand" aria-label={m.home_label()}
				><img src="/assets/logo-mark.svg" alt="" />poppynz</a
			>
			<p style="font:400 14px/1.6 'Inter',sans-serif;color:#444650;max-width:320px">{c.tagline}</p>
			<p style="display:flex;align-items:flex-start;gap:8px;font:400 13px/1.5 'Inter',sans-serif;color:#444650">
				<i class="las la-shield-alt" style="font-size:16px;color:#005782"></i>{c.trust}
			</p>
			<a href="mailto:{c.email}" style="font:400 14px 'Inter',sans-serif">{c.email}</a>
		</div>
		{#each c.columns as col (col.heading)}
			<div class="ftr-col">
				<span class="label">{col.heading}</span>
				{#each col.links as link (link.label)}
					{#if link.contact}
						<button type="button" class="ftr-link" aria-haspopup="dialog" onclick={() => (contact.open = true)}
							>{link.label}</button
						>
					{:else}
						<a href={link.page ? pageUrl(link.page, lang()) : link.url}>{link.label}</a>
					{/if}
				{/each}
			</div>
		{/each}
	</div>
	<div class="ftr-bottom">
		<span style="display:inline-flex;align-items:center;gap:6px"
			>{c.copyright} <i class="las la-heart heart"></i> · {c.prices}</span
		>
		<LangSwitch />
	</div>
</footer>

<style>
	/* The Contact entry opens a dialog, so it is a button dressed as the column's links. */
	.ftr-link {
		align-self: flex-start;
		padding: 0;
		border: none;
		background: none;
		font: inherit;
		color: #1a3375;
		cursor: pointer;
		text-align: left;
	}
	.ftr-link:hover {
		color: #005782;
	}
</style>

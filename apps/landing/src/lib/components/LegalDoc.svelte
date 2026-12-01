<script lang="ts">
	import { LEGAL, LEGAL_COMMON, LEGAL_DOCS, type LegalDocKey } from '#lib/content/legal.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { PAGES, pageUrl } from '#lib/site.ts';

	let { doc }: { doc: LegalDocKey } = $props();

	const d = $derived(pick(LEGAL[doc]));
	const common = $derived(pick(LEGAL_COMMON));
	/** Anchor of a section: its number, or its position for the unnumbered one (the static site used
	 * the 0-based index, which collided with "s10" on the Privacy Policy). */
	const anchor = (n: string | null, i: number) => `s${n ?? i + 1}`;
</script>

<svelte:head>
	<title>{pick(PAGES[doc].title)} — Poppynz</title>
	<meta name="description" content={d.intro} />
</svelte:head>

<section data-section="Legal hero" class="navy">
	<div
		class="wrap"
		style="padding:clamp(48px,6vw,72px) clamp(24px,5vw,96px);display:flex;flex-direction:column;gap:18px;animation:rise .6s cubic-bezier(.2,.8,.2,1) both"
	>
		<nav class="legal-tabs">
			{#each LEGAL_DOCS as k (k)}
				<a href={pageUrl(k, lang())} class={{ on: k === doc }}>{pick(PAGES[k].title)}</a>
			{/each}
		</nav>
		<p class="eyebrow-light"><span class="dash-still"></span>{common.eyebrow}</p>
		<h1 style="font:800 clamp(36px,4.4vw,56px)/1.05 'Hanken Grotesk',sans-serif;letter-spacing:-.02em;color:#fff">{d.title}</h1>
		<p style="font:400 17px/1.6 'Inter',sans-serif;color:#B9C6E8;max-width:760px">{d.intro}</p>
		<p class="note-light"><i class="las la-calendar" style="font-size:16px"></i>{d.note}</p>
	</div>
</section>

<section data-section="Legal body" class="legal-body">
	<aside class="legal-toc">
		<span class="label" style="margin-bottom:6px">{common.tocLabel}</span>
		{#each d.sections as s, i (i)}
			<a href="#{anchor(s.n, i)}"><span>{s.n ?? ''}</span>{s.title}</a>
		{/each}
	</aside>
	<article class="legal-article">
		{#each d.sections as s, i (i)}
			<section id={anchor(s.n, i)} class="legal-sec">
				<div class="head">
					{#if s.n}<span class="num">{s.n}</span>{/if}
					<h2>{s.title}</h2>
				</div>
				{#if s.lead}<p>{s.lead}</p>{/if}
				{#each s.subs ?? [] as sub, j (j)}
					<div class="legal-sub">
						<h3>{sub.title}</h3>
						<ul>
							{#each sub.items as item, l (l)}
								<li><i class="las la-check"></i><span>{item}</span></li>
							{/each}
						</ul>
					</div>
				{/each}
				{#if s.items}
					<ul>
						{#each s.items as item, j (j)}
							<li><i class="las la-check"></i><span>{item}</span></li>
						{/each}
					</ul>
				{/if}
				{#if s.tail}<p class="tail">{s.tail}</p>{/if}
			</section>
		{/each}
		<div class="legal-contact">
			<p>{common.contact}</p>
			<a href="mailto:{common.contactEmail}"><i class="las la-envelope"></i>{common.contactEmail}</a>
		</div>
	</article>
</section>

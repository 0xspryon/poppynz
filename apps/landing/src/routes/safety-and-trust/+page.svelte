<script lang="ts">
	import Octo from '#lib/components/Octo.svelte';
	import Deco from '#lib/components/Deco.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import { SAFETY } from '#lib/content/safety.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { APP, PAGES, SUPPORT_EMAIL } from '#lib/site.ts';

	const c = $derived(pick(SAFETY));
	const title = $derived(`${PAGES.safety.title[lang()]} — Poppynz`);

	/** The hero's jump links, in the order of c.hero.nav. */
	const ANCHORS = ['#helpers', '#families', '#admin', '#data', '#never'];
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={c.hero.lead} />
</svelte:head>

<section
	data-section="Hero"
	style="position:relative;padding:clamp(48px,7vw,88px) clamp(24px,5vw,96px);max-width:1920px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:clamp(32px,5vw,64px);align-items:center"
>
	<Deco />
	<div class="hero-copy" style="gap:24px">
		<p class="eyebrow"><span class="dash"></span>{c.hero.eyebrow}</p>
		<h1
			style="font:var(--font-h1);letter-spacing:-.02em;color:#1A3375;text-wrap:balance"
		>
			{c.hero.title}
		</h1>
		<p style="font:400 clamp(16px,1.4vw,19px)/1.6 'Inter',sans-serif;color:#444650;max-width:560px">{c.hero.lead}</p>
		<div style="display:flex;flex-wrap:wrap;gap:10px">
			{#each c.hero.nav as label, i (label)}
				<a href={ANCHORS[i]} class="pill-nav">{label}</a>
			{/each}
		</div>
	</div>
	<div style="display:flex;justify-content:center">
		<div
			class="shadow-deep"
			style="width:min(100%,420px);display:flex;flex-direction:column;gap:14px;padding:24px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2"
		>
			<div style="display:flex;justify-content:space-between;align-items:center">
				<span class="label">{c.hero.card.label}</span><span class="vetted"
					><i class="las la-check-circle"></i>{c.hero.card.vetted}</span
				>
			</div>
			{#each c.hero.card.rows as row (row.label)}
				<div class="row-item" style="background:#F7F9FF">
					<span class="lbl"><i class="las la-{row.icon}"></i>{row.label}</span><span
						class="chip chip-{row.kind}"
						style="white-space:nowrap">{row.chip}</span
					>
				</div>
			{/each}
			<p style="font:400 13px/1.5 'Inter',sans-serif;color:#444650">{c.hero.card.note}</p>
		</div>
	</div>
</section>

<section id="helpers" data-section="Helper checks" class="band">
	<div class="sec wrap stack-40">
		<div class="stack-16" style="max-width:760px">
			<p class="eyebrow">{c.checks.eyebrow}</p>
			<h2 class="h2">{c.checks.title}</h2>
		</div>
		<div class="grid-cards helper-checks">
			{#each c.checks.cards as card, i (card.title)}
				<div class="card art-card {i % 2 ? 'tint-pink' : 'tint-blue'}">
					<div style="display:flex;justify-content:space-between;align-items:center">
						<span class="chip chip-{card.kind}">{card.chip}</span>
					</div>
					<h3 class="h3">{card.title}</h3>
					<p class="body-15">{@html card.what}</p>
					<p class="body-15">{@html card.why}</p>
					<img class="art" src="/assets/illustrations/{card.file}" alt="" loading="lazy" />
				</div>
			{/each}
		</div>
	</div>
</section>

<section data-section="Credibled" class="sec wrap">
	<div class="grid-2" style="padding:clamp(28px,4vw,48px);border-radius:14px;background:#FDEBE0;border:1.5px solid #F5C9A8">
		<div style="display:flex;flex-direction:column;gap:18px">
			<div style="display:flex;align-items:center;gap:10px">
				<span style="width:12px;height:12px;border-radius:999px;background:#F26E21"></span>
				<p class="eyebrow-dark">{c.credibled.eyebrow}</p>
			</div>
			<h2 class="h2-sm">{c.credibled.title}</h2>
			<p class="lead">{c.credibled.lead}</p>
		</div>
		<ul style="display:flex;flex-direction:column;gap:12px">
			{#each c.credibled.points as point (point)}
				<li
					style="display:flex;gap:14px;align-items:flex-start;padding:16px 18px;border-radius:8px;background:#fff;border:1.5px solid #F5C9A8"
				>
					<i class="las la-check" style="color:#F26E21;font-size:20px;margin-top:1px"></i><span
						style="font:400 15px/1.5 'Inter',sans-serif">{point}</span
					>
				</li>
			{/each}
		</ul>
	</div>
</section>

<section id="admin" data-section="Human review" class="navy">
	<div class="sec wrap grid-2">
		<div class="stack-20">
			<p class="eyebrow-light"><span class="dash"></span>{c.review.eyebrow}</p>
			<h2 class="h2-light">{c.review.title} <span class="accent">{c.review.titleAccent}</span></h2>
			<p class="lead-light" style="max-width:560px">{c.review.lead1}</p>
			<p class="lead-light" style="max-width:560px">{c.review.lead2}</p>
		</div>
		<ol style="display:flex;flex-direction:column;gap:12px">
			{#each c.review.steps as step (step.n)}
				<li class="row-dark" style="align-items:flex-start">
					<span class="num-light" style="margin-top:3px">{step.n}</span><span
						style="display:flex;flex-direction:column;gap:4px"
						><span style="font:700 17px 'Hanken Grotesk',sans-serif;color:#fff">{step.title}</span><span
							style="font:400 15px/1.5 'Inter',sans-serif;color:#B9C6E8">{step.text}</span
						></span
					>
				</li>
			{/each}
		</ol>
	</div>
</section>

<section id="families" data-section="Two-way verification" class="sec wrap grid-2">
	<div class="card-shadow" style="height:clamp(300px,36vw,480px);border-radius:14px;overflow:hidden">
		<Photo
			src="https://images.unsplash.com/photo-1504151932400-72d4384f04b3?auto=format&fit=crop&w=1200&q=80"
			alt={c.families.alt}
			credit={c.families.credit}
			href="https://unsplash.com/@picsea"
		/>
	</div>
	<div class="stack-20">
		<p class="eyebrow">{c.families.eyebrow}</p>
		<h2 class="h2">{c.families.title}</h2>
		<p class="lead">{c.families.lead}</p>
		<ul class="checks checks-top">
			{#each c.families.checks as check (check)}
				<li><i class="las la-check"></i>{check}</li>
			{/each}
		</ul>
	</div>
</section>

<section id="data" data-section="Your data" class="band">
	<div class="sec wrap stack-40">
		<div class="stack-16" style="max-width:760px">
			<p class="eyebrow">{c.data.eyebrow}</p>
			<h2 class="h2">{c.data.title}</h2>
		</div>
		<div class="grid-cards">
			{#each c.data.cards as card (card.title)}
				<div class="card">
					<span class="bubble bubble-tint"><i class="las la-{card.icon}"></i></span>
					<h3 class="h3">{card.title}</h3>
					<p class="body-15">{card.text}</p>
				</div>
			{/each}
		</div>
	</div>
</section>

<section
	id="never"
	data-section="What we never do"
	class="sec wrap"
	style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:clamp(32px,5vw,64px);align-items:start"
>
	<div class="stack-16">
		<p class="eyebrow">{c.never.eyebrow}</p>
		<h2 class="h2" style="text-wrap:initial">{c.never.title}</h2>
	</div>
	<ul class="span-2" style="display:flex;flex-direction:column;gap:10px">
		{#each c.never.items as item (item)}
			<li
				style="display:flex;gap:14px;align-items:flex-start;padding:18px 20px;border-radius:8px;background:#fff;border:1.5px solid #D6E2F2"
			>
				<i class="las la-times-circle" style="color:#BA1A1A;font-size:22px;flex:none"></i><span
					style="font:400 16px/1.5 'Inter',sans-serif">{item}</span
				>
			</li>
		{/each}
	</ul>
</section>

<section data-section="Final CTA" class="cta band-top">
	<div class="cta-inner" style="max-width:680px">
		<Octo />
		<h2 class="h2-cta">{c.cta.title}</h2>
		<p>{c.cta.text}</p>
		<div class="btn-row-center">
			<a href={APP.signUp} class="btn-primary">{c.cta.primary}</a>
			<a href="mailto:{SUPPORT_EMAIL}" class="btn-outline">{c.cta.secondary}</a>
		</div>
	</div>
</section>

<style>
	/* The content's "What it is." / "Why we ask." lead-ins are plain <strong> tags. */
	.helper-checks :global(strong) {
		color: #001e30;
	}
</style>

<script lang="ts">
	import Octo from '#lib/components/Octo.svelte';
	import Deco from '#lib/components/Deco.svelte';
	import Faq from '#lib/components/Faq.svelte';
	import Video from '#lib/components/Video.svelte';
	import { HELPERS } from '#lib/content/helpers.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { APP, PAGES, pageUrl } from '#lib/site.ts';

	const c = $derived(pick(HELPERS));

	/** The chip colour of each onboarding step: the helper's two steps, the admin review, approval. */
	const STEP_CHIP = ['chip-info', 'chip-info', 'chip-req', 'chip-ok'];
</script>

<svelte:head>
	<title>{PAGES.helpers.title[lang()]} — Poppynz</title>
	<meta name="description" content={c.hero.lead} />
</svelte:head>

<section
	data-section="Hero"
	style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));min-height:560px"
>
	<Deco />
	<div
		class="hero-copy navy"
		style="justify-content:space-between;gap:28px;padding:clamp(40px,5vw,56px) clamp(24px,5vw,96px)"
	>
		<div class="stack-24">
			<p class="eyebrow-light"><span class="dash"></span>{c.hero.eyebrow}</p>
			<h1
				style="font:var(--font-h1);letter-spacing:-.02em;color:#fff;text-wrap:balance"
			>
				{c.hero.title} <span class="accent-pink">{c.hero.titleAccent}</span>
				{c.hero.titleTail}
			</h1>
			<p style="font:400 17px/1.65 'Inter',sans-serif;color:#B9C6E8;max-width:480px">{c.hero.lead}</p>
			<div class="btn-row">
				<a href={APP.signUp} class="btn-primary-15">{c.hero.ctaPrimary}</a>
				<a href="#documents" class="btn-ghost-light">{c.hero.ctaSecondary}</a>
			</div>
		</div>
	</div>
	<div style="min-height:320px">
		<Video
			id="help-hero"
			poster="https://images.pexels.com/videos/5302510/pexels-photo-5302510.jpeg?auto=compress&w=1260"
			src={c.hero.video.src}
			page={c.hero.video.creditUrl}
			credit={c.hero.video.credit}
		/>
	</div>
</section>

<section data-section="Why join" class="sec wrap stack-40">
	<div class="stack-16" style="max-width:720px">
		<p class="eyebrow">{c.why.eyebrow}</p>
		<h2 class="h2">{c.why.title}</h2>
	</div>
	<div class="grid-cards-4">
		{#each c.why.cards as card, i (card.file)}
			<div class={['card-white card-shadow art-card', i % 2 ? 'tint-pink' : 'tint-blue']}>
				<h3 class="h3">{card.title}</h3>
				<p class="body-15">{card.text}</p>
				<img class="art" src="/assets/illustrations/{card.file}" alt="" loading="lazy" />
			</div>
		{/each}
	</div>
</section>

<section data-section="Set your rates" class="band">
	<div class="sec wrap grid-2">
		<div class="stack-20">
			<p class="eyebrow">{c.rates.eyebrow}</p>
			<h2 class="h2">{c.rates.title}</h2>
			<p class="lead">{c.rates.lead1}</p>
			<p class="lead">{c.rates.lead2}</p>
		</div>
		<div
			style="width:min(100%,440px);justify-self:center;display:flex;flex-direction:column;gap:12px;padding:24px;border-radius:14px;background:#F7F9FF;border:1.5px solid #D6E2F2"
		>
			<span class="label">{c.rates.panel.label}</span>
			{#each c.rates.panel.rows as row (row.file)}
				<div class="row-item">
					<span class="lbl"
						><span class="thumb"><img src="/assets/services/{row.file}.webp" alt="" loading="lazy" /></span>{row.name}</span
					><span class="rate">{row.rate}</span>
				</div>
			{/each}
			<div class="row-item" style="border-style:dashed;border-color:#C5C6D2">
				<span class="lbl" style="color:#444650"><i class="las la-pen"></i>{c.rates.panel.custom.name}</span><span
					class="rate"
					style="display:inline-block;background:transparent">{c.rates.panel.custom.rate}</span
				>
			</div>
			<button type="button" class="svc-add"><i class="las la-plus"></i>{c.rates.panel.add}</button>
		</div>
	</div>
</section>

<section id="documents" data-section="Onboarding" class="sec wrap stack-40">
	<div class="stack-16" style="max-width:720px">
		<p class="eyebrow">{c.onboarding.eyebrow}</p>
		<h2 class="h2">{c.onboarding.title}</h2>
	</div>
	<ol class="grid-cards">
		{#each c.onboarding.steps as step, i (step.icon)}
			<li class="card-white">
				<span style="display:flex;justify-content:space-between;align-items:center"
					><span class="bubble bubble-tint"><i class="las la-{step.icon}"></i></span><span
						class="chip {STEP_CHIP[i]}">{step.chip}</span
					></span
				>
				<h3 class="h3">{step.title}</h3>
				<p class="body-15">{step.text}</p>
			</li>
		{/each}
	</ol>
	<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:20px">
		<div
			class="card-shadow stack-16"
			style="padding:28px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2"
		>
			<div style="display:flex;align-items:center;gap:10px">
				<span class="chip chip-req">{c.onboarding.required.chip}</span>
				<h3 style="font:700 22px 'Hanken Grotesk',sans-serif;letter-spacing:-.01em;color:#1A3375">
					{c.onboarding.required.title}
				</h3>
			</div>
			<ul class="checks checks-top">
				{#each c.onboarding.required.items as item (item)}
					<li><i class="las la-check"></i><span>{@html item}</span></li>
				{/each}
			</ul>
			<div class="credibled"><span class="dot"></span><span>{@html c.onboarding.required.credibled}</span></div>
		</div>
		<div
			class="card-shadow stack-16"
			style="padding:28px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2"
		>
			<div style="display:flex;align-items:center;gap:10px">
				<span class="chip chip-info">{c.onboarding.optional.chip}</span>
				<h3 style="font:700 22px 'Hanken Grotesk',sans-serif;letter-spacing:-.01em;color:#1A3375">
					{c.onboarding.optional.title}
				</h3>
			</div>
			<ul class="checks checks-top">
				{#each c.onboarding.optional.items as item (item)}
					<li><i class="las la-plus plus"></i><span>{@html item}</span></li>
				{/each}
			</ul>
			<p class="muted-14" style="margin-top:auto">{c.onboarding.optional.note}</p>
		</div>
	</div>
</section>

<section id="earnings" data-section="Earnings" class="band">
	<div class="sec wrap grid-2">
		<div class="stack-20">
			<p class="eyebrow">{c.earnings.eyebrow}</p>
			<h2 class="h2">{c.earnings.title}</h2>
			<p class="lead">{c.earnings.lead}</p>
			<a href="{pageUrl('families', lang())}#fees" class="link-arrow">{c.earnings.link} <i class="las la-arrow-right"></i></a>
		</div>
		<div
			style="display:flex;flex-direction:column;padding:28px;border-radius:14px;background:#F7F9FF;border:1.5px solid #D6E2F2;max-width:460px;width:100%;justify-self:center"
		>
			<span class="label" style="margin-bottom:16px">{c.earnings.example.label}</span>
			{#each c.earnings.example.rows as row (row.label)}
				<div class="price-row"><span>{row.label}</span><b>{row.amount}</b></div>
			{/each}
			<div class="price-total">
				<span>{c.earnings.example.totalLabel}</span><span class="big"
					>{c.earnings.example.total} <span class="cur">{c.earnings.example.currency}</span></span
				>
			</div>
		</div>
	</div>
</section>

<section data-section="Major-domo" class="sec wrap">
	<div class="grid-2 md-panel card-shadow">
		<div class="stack-20" style="align-self:stretch">
			<p class="eyebrow md-eyebrow"><span class="dash"></span>{c.major.eyebrow}</p>
			<h2 class="h2">{c.major.title} <span class="accent-pink">{c.major.titleAccent}</span></h2>
			<p class="lead" style="max-width:560px">{c.major.lead}</p>
			<img
				class="art-free"
				src="/assets/illustrations/major-domo.png"
				width="420"
				height="420"
				alt=""
				loading="lazy"
			/>
		</div>
		<ul style="display:flex;flex-direction:column;gap:12px">
			{#each c.major.rows as row (row.n)}
				<li class="md-row">
					<span class="md-num">{row.n}</span><span>{row.text}</span>
				</li>
			{/each}
		</ul>
	</div>
</section>

<Faq eyebrow={c.faq.eyebrow} title={c.faq.title} note={c.faq.lead} faqs={c.faq.items} />
<section data-section="Final CTA" class="cta" style="border-top:1.5px solid #D6E2F2">
	<div class="cta-inner" style="max-width:680px">
		<Octo />
		<h2 class="h2-cta">{c.cta.title}</h2>
		<p>{c.cta.text}</p>
		<a href={APP.signUp} class="btn-primary">{c.cta.button}</a>
	</div>
</section>

<style>
	/* Major-domo: a pink tinted card like the "Why become a Mom Helper" cards above it. */
	.md-panel {
		position: relative;
		overflow: hidden;
		padding: clamp(32px, 5vw, 64px);
		border-radius: 14px;
		background: #fce3f4;
		border: 1.5px solid #f5c9e4;
	}
	.md-panel .art-free {
		height: clamp(170px, 18vw, 240px);
		filter: drop-shadow(0 6px 10px rgba(0, 29, 90, 0.12));
		transform-origin: 50% 100%;
		animation:
			idle-bob 4s ease-in-out infinite,
			idle-sway 6s ease-in-out infinite;
	}
	.md-eyebrow {
		color: #a5106f;
	}
	.md-row {
		display: flex;
		gap: 16px;
		align-items: center;
		padding: 18px 20px;
		border-radius: 8px;
		background: #fff;
		border: 1.5px solid #f5c9e4;
		font: 400 16px 'Inter', sans-serif;
		color: #1a3375;
	}
	.md-row:hover {
		border-color: #ea42b9;
		transform: translateX(4px);
	}
	.md-num {
		display: inline-flex;
		flex: none;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border-radius: 999px;
		background: #fce3f4;
		font: 800 14px 'Hanken Grotesk', sans-serif;
		color: #a5106f;
	}
	.svc-add {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 12px;
		border-radius: 8px;
		border: 1.5px solid #1a3375;
		background: transparent;
		color: #1a3375;
		font: 600 14px 'Inter',sans-serif;
		cursor: pointer;
	}
	.svc-add:hover {
		background: #ecf4ff;
	}
	.thumb {
		flex: none;
		display: flex;
		width: 36px;
		height: 36px;
		align-items: flex-end;
		justify-content: center;
		border-radius: 999px;
		background: #e1f0ff;
		overflow: hidden;
	}
	.thumb img {
		display: block;
		width: 30px;
		height: 30px;
		object-fit: contain;
		object-position: bottom;
		margin-bottom: -2px;
	}
</style>

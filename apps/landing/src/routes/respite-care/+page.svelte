<script lang="ts">
	import Deco from '#lib/components/Deco.svelte';
	import Faq from '#lib/components/Faq.svelte';
	import { RESPITE } from '#lib/content/respite.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { PAGES, RESPITE_SIGN_UP } from '#lib/site.ts';

	const c = $derived(pick(RESPITE));
	const title = $derived(`${PAGES.respite.title[lang()]} — Poppynz`);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={c.hero.lead} />
</svelte:head>

{#snippet actions()}
	<a href={RESPITE_SIGN_UP.family} class="btn-primary-15">{c.hero.find}</a>
	<a href={RESPITE_SIGN_UP.helper} class="btn-outline-14">{c.hero.offer}</a>
{/snippet}

<section data-section="Hero" class="sec split" style="position:relative;align-items:center">
	<Deco />
	<div class="hero-copy" style="gap:24px">
		<p class="eyebrow pink-eyebrow"><span class="dash"></span>{c.hero.eyebrow}</p>
		<h1 style="font:var(--font-h1);letter-spacing:-.02em;color:#1A3375;text-wrap:balance">{c.hero.title}</h1>
		<p style="font:400 19px/1.6 'Inter',sans-serif;color:#444650;max-width:560px">{c.hero.lead}</p>
		<div class="btn-row">{@render actions()}</div>
		<p class="trust"><i class="las la-shield-alt" aria-hidden="true"></i>{c.hero.trust}</p>
	</div>
	<div class="price">
		<h2 class="h3">{c.price.title}</h2>
		<dl>
			{#each c.price.rows as row (row.label)}
				<div><dt>{row.label}</dt><dd>{row.value}</dd></div>
			{/each}
			<div class="total"><dt>{c.price.total}</dt><dd>{c.price.totalValue}</dd></div>
		</dl>
		<p>{c.price.note}</p>
	</div>
</section>

<section data-section="Visit" class="band">
	<div class="sec wrap stack-40">
		<div class="stack-16" style="max-width:680px">
			<p class="eyebrow">{c.visit.eyebrow}</p>
			<h2 class="h2">{c.visit.title}</h2>
			<p class="lead">{c.visit.lead}</p>
		</div>
		<ul class="cards">
			{#each c.visit.items as item (item.icon)}
				<li class="card pink">
					<i class="las {item.icon}" aria-hidden="true"></i>
					<h3 class="h3">{item.title}</h3>
					<p class="body-15">{item.text}</p>
				</li>
			{/each}
		</ul>
		<p class="body-15">{c.visit.note}</p>
	</div>
</section>

<section data-section="Choosing a helper">
	<div class="sec wrap split">
		<div class="stack-24">
			<div class="stack-16">
				<p class="eyebrow">{c.choose.eyebrow}</p>
				<h2 class="h2">{c.choose.title}</h2>
				<p class="lead">{c.choose.lead}</p>
			</div>
			<div class="card-white">
				<p class="body-15">{c.choose.verifiedTitle}</p>
				<ul class="ticks">
					{#each c.choose.verified as line (line)}
						<li><i class="las la-check-circle" aria-hidden="true"></i>{line}</li>
					{/each}
				</ul>
				<p class="body-15">{c.choose.ownWords}</p>
			</div>
		</div>
		<ol class="stack-16">
			{#each c.choose.steps as step (step.n)}
				<li class="card">
					<h3 class="h3"><span class="accent-pink">{step.n}</span> {step.title}</h3>
					<p class="body-15">{step.text}</p>
				</li>
			{/each}
		</ol>
	</div>
</section>

<section data-section="Pricing" class="band">
	<div class="sec wrap split" style="align-items:center">
		<div class="stack-16">
			<p class="eyebrow">{c.pricing.eyebrow}</p>
			<h2 class="h2">{c.pricing.title}</h2>
			<p class="lead">{c.pricing.text}</p>
			<p class="body-15">{c.pricing.eligibility}</p>
		</div>
		<p class="example">{c.pricing.example}</p>
	</div>
</section>

<section data-section="Receipts and funding">
	<div class="sec wrap split">
		<div class="stack-16">
			<p class="eyebrow">{c.funding.eyebrow}</p>
			<h2 class="h2">{c.funding.title}</h2>
			<p class="lead">{c.funding.lead}</p>
		</div>
		<div class="stack-24">
			<ul class="ticks">
				{#each c.funding.points as point (point)}
					<li><i class="las la-file-alt" aria-hidden="true"></i>{point}</li>
				{/each}
			</ul>
			<div class="card-white">
				<h3 class="h3">{c.funding.linksTitle}</h3>
				{#each c.funding.links as link (link.url)}
					<a href={link.url} target="_blank" rel="noopener noreferrer" class="ext"
						>{link.label} <i class="las la-external-link-alt" aria-hidden="true"></i></a
					>
				{/each}
				<p class="body-15">{c.funding.linksNote}</p>
			</div>
		</div>
	</div>
</section>

<Faq eyebrow={c.faq.eyebrow} title={c.faq.title} note={c.faq.note} faqs={c.faq.items} />

<section data-section="Call to action" class="sec" style="text-align:center">
	<div class="cta-inner stack-20" style="align-items:center;max-width:640px;margin:0 auto">
		<h2 class="h2-cta">{c.cta.title}</h2>
		<p class="lead">{c.cta.text}</p>
		<div class="btn-row-center">{@render actions()}</div>
	</div>
</section>

<style>
	.split {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
		gap: clamp(32px, 5vw, 64px);
		align-items: start;
	}
	.pink-eyebrow {
		color: #b01b80;
	}
	.price {
		justify-self: center;
		width: 440px;
		max-width: 100%;
		padding: 28px;
		border-radius: 14px;
		border: 1.5px solid #f5c9e4;
		background: #fce3f4;
		font: 400 16px/1.5 'Inter', sans-serif;
		color: #001e30;
		position: relative;
	}
	.price dl {
		margin: 16px 0;
	}
	.price dl div {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 8px 0;
	}
	.price dd {
		margin: 0;
		white-space: nowrap;
	}
	.price .total {
		border-top: 1.5px solid #ea42b9;
		font-weight: 700;
		font-size: 20px;
		color: #1a3375;
	}
	.price p {
		font-size: 14px;
		color: #444650;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: 16px;
	}
	.card.pink {
		background: #fce3f4;
		border-color: #f5c9e4;
	}
	.card.pink i {
		font-size: 32px;
		color: #b01b80;
	}
	.ticks {
		display: flex;
		flex-direction: column;
		gap: 12px;
		font: 400 15px/1.55 'Inter', sans-serif;
		color: #001e30;
	}
	.ticks li {
		display: flex;
		gap: 10px;
	}
	.ticks i {
		flex: none;
		font-size: 20px;
		color: #b01b80;
	}
	.example {
		padding: clamp(28px, 4vw, 44px);
		border-radius: 14px;
		background: #1a3375;
		color: #fff;
		font: 700 clamp(22px, 3vw, 30px)/1.35 'Hanken Grotesk', sans-serif;
		text-wrap: balance;
	}
	.ext {
		font: 600 15px 'Inter', sans-serif;
	}
</style>

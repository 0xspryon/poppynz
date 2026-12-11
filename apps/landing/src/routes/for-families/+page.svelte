<script lang="ts">
	import Octo from '#lib/components/Octo.svelte';
	import Deco from '#lib/components/Deco.svelte';
	import Faq from '#lib/components/Faq.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import ServiceCards from '#lib/components/ServiceCards.svelte';
	import Video from '#lib/components/Video.svelte';
	import { FAMILIES } from '#lib/content/families.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { APP, PAGES, pageUrl } from '#lib/site.ts';

	const c = $derived(pick(FAMILIES));
</script>

<svelte:head>
	<title>{PAGES.families.title[lang()]} — Poppynz</title>
	<meta name="description" content={c.hero.lead} />
</svelte:head>

<section
	data-section="Hero"
	style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:clamp(32px,5vw,64px);padding:clamp(48px,7vw,80px) clamp(24px,5vw,96px);align-items:center;max-width:1920px;margin:0 auto"
>
	<Deco />
	<div class="hero-copy" style="gap:24px">
		<p class="eyebrow"><span class="dash"></span>{c.hero.eyebrow}</p>
		<h1
			style="font:var(--font-h1);letter-spacing:-.02em;color:#1A3375;text-wrap:balance"
		>
			{c.hero.title}
		</h1>
		<p style="font:400 clamp(16px,1.4vw,19px)/1.6 'Inter',sans-serif;color:#444650;max-width:540px">{c.hero.lead}</p>
		<div class="btn-row">
			<a href={APP.signUp} class="btn-primary-15">{c.hero.ctaPrimary}</a>
			<a href="#how" class="btn-outline-14">{c.hero.ctaSecondary}</a>
		</div>
		<p class="trust"><i class="las la-shield-alt"></i>{c.hero.trust}</p>
	</div>
	<div
		style="height:clamp(320px,42vw,560px);border-radius:14px;overflow:hidden;box-shadow:0 28px 60px -30px rgba(0,29,90,.4)"
	>
		<Video
			id="fam-hero"
			poster="https://images.pexels.com/videos/4499352/pexels-photo-4499352.jpeg?auto=compress&w=1260"
			src={c.hero.video.src}
			page="https://www.pexels.com/video/mother-helping-her-son-on-his-homework-4499352/"
			credit={c.hero.video.credit}
		/>
	</div>
</section>

<section id="how" data-section="Benefits" class="band">
	<div class="sec wrap stack-40">
		<div class="stack-16" style="max-width:720px">
			<p class="eyebrow">{c.benefits.eyebrow}</p>
			<h2 class="h2">{c.benefits.title}</h2>
		</div>
		<div class="grid-cards-4">
			{#each c.benefits.cards as card, i (card.file)}
				<div class={['card art-card', i % 2 ? 'tint-pink' : 'tint-blue']}>
					<h3 class="h3">{card.title}</h3>
					<p class="body-15">{card.text}</p>
					<img class="art" src="/assets/illustrations/{card.file}" alt="" loading="lazy" />
				</div>
			{/each}
		</div>
	</div>
</section>

<!-- What a helper can do for you: the same eight cards as the home page. -->
<ServiceCards plain />

<section data-section="Helper profile" class="sec wrap grid-2-400">
	<div class="stack-20">
		<p class="eyebrow">{c.profile.eyebrow}</p>
		<h2 class="h2">{c.profile.title}</h2>
		<p class="lead">{c.profile.lead}</p>
		<ul class="checks checks-top">
			{#each c.profile.checks as check (check)}
				<li><i class="las la-check"></i><span>{@html check}</span></li>
			{/each}
		</ul>
	</div>
	<div style="display:flex;justify-content:center">
		<div
			class="shadow-deep"
			style="width:min(100%,420px);display:flex;flex-direction:column;gap:18px;padding:24px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2"
		>
			<div style="display:flex;gap:16px;align-items:center">
				<div style="width:72px;height:72px;border-radius:999px;overflow:hidden;flex:none">
					<Photo
						shape="circle"
						hideCredit
						src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80"
						alt="Maria"
						credit={c.profile.card.photoCredit}
						href="https://unsplash.com/@chrisjoelcampbell"
					/>
				</div>
				<div style="display:flex;flex-direction:column;gap:6px">
					<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
						<span style="font:700 22px 'Hanken Grotesk',sans-serif;letter-spacing:-.01em;color:#001E30"
							>{c.profile.card.name}
							<i
								class="las la-hand-peace"
								style="display:inline-block;font-size:20px;color:#37B5FF;transform-origin:70% 90%;animation:wave 3s ease-in-out infinite"
							></i></span
						><span class="vetted"><i class="las la-check-circle"></i>{c.profile.card.vetted}</span>
					</div>
					<span style="display:flex;align-items:center;gap:6px;font:400 14px 'Inter',sans-serif;color:#444650"
						><i class="las la-map-marker" style="color:#005782"></i>{c.profile.card.location}</span
					>
				</div>
			</div>
			<p style="font:400 15px/1.6 'Inter',sans-serif;color:#444650">{c.profile.card.bio}</p>
			<div style="display:flex;flex-direction:column;gap:8px">
				<span class="label">{c.profile.card.servicesLabel}</span>
				{#each c.profile.card.services as service (service.name)}
					<div
						style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:8px;background:#F7F9FF;border:1.5px solid #D6E2F2;font:500 15px 'Inter',sans-serif"
					>
						<span>{service.name}</span><span style="font:700 15px 'Hanken Grotesk',sans-serif;color:#1A3375">{service.rate}</span>
					</div>
				{/each}
			</div>
			<div style="display:flex;gap:6px;flex-wrap:wrap">
				{#each c.profile.card.chips as chip (chip)}
					<span class="chip chip-info">{chip}</span>
				{/each}
			</div>
			<a
				href={APP.signUp}
				class="btn-primary-15"
				style="display:flex;justify-content:center;padding:12px;font:600 15px 'Inter',sans-serif">{c.profile.card.cta}</a
			>
		</div>
	</div>
</section>

<section data-section="Safety in depth" class="navy">
	<div class="sec wrap stack-40">
		<div class="stack-16" style="max-width:760px">
			<p class="eyebrow-light"><span class="dash"></span>{c.safety.eyebrow}</p>
			<h2 class="h2-light">
				{c.safety.title} <span class="accent">{c.safety.titleAccent}</span>
				{c.safety.titleTail}
			</h2>
		</div>
		<ol class="grid-cards">
			{#each c.safety.steps as step (step.n)}
				<li class="card-dark">
					<span class="num-light">{step.n}</span>
					<h3 style="font:700 20px 'Hanken Grotesk',sans-serif;letter-spacing:-.01em;color:#fff">{step.title}</h3>
					<p style="font:400 15px/1.55 'Inter',sans-serif;color:#B9C6E8">{step.text}</p>
				</li>
			{/each}
		</ol>
		<div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between">
			<p class="note-light" style="font-size:14px"><i class="las la-lock" style="font-size:16px"></i>{c.safety.note}</p>
			<a href={pageUrl('safety', lang())} class="btn-ghost-light-15" style="padding:12px 20px"
				>{c.safety.cta} <i class="las la-arrow-right"></i></a
			>
		</div>
	</div>
</section>

<section id="fees" data-section="Fee" class="sec wrap grid-2">
	<div class="stack-20">
		<p class="eyebrow">{c.fee.eyebrow}</p>
		<h2 class="h2">{c.fee.title}</h2>
		<p class="lead">{c.fee.lead}</p>
		<a href="{pageUrl('helpers', lang())}#earnings" class="link-arrow">{c.fee.link} <i class="las la-arrow-right"></i></a>
	</div>
	<div
		class="card-shadow"
		style="display:flex;flex-direction:column;gap:0;padding:28px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2;max-width:460px;width:100%;justify-self:center"
	>
		<span class="label" style="margin-bottom:16px">{c.fee.example.label}</span>
		{#each c.fee.example.rows as row (row.label)}
			<div class="price-row"><span>{row.label}</span><b>{row.amount}</b></div>
		{/each}
		<div class="price-total">
			<span>{c.fee.example.totalLabel}</span><span class="big"
				>{c.fee.example.total} <span class="cur">{c.fee.example.currency}</span></span
			>
		</div>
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

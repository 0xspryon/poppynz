<script lang="ts">
	import Deco from '#lib/components/Deco.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import Video from '#lib/components/Video.svelte';
	import { HOME } from '#lib/content/home.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { reveal } from '#lib/reveal.ts';
	import { APP, pageUrl } from '#lib/site.ts';

	const c = $derived(pick(HOME));

	/** Natural sizes of the service illustrations in static/assets/services. */
	const ART: Record<string, [number, number]> = {
		childcare: [400, 396],
		tutoring: [400, 400],
		'elderly-check-in': [326, 400],
		'pet-minding': [400, 360],
		'meal-preparation': [390, 400],
		'light-housekeeping': [211, 400],
		'yard-help': [395, 400],
		packages: [400, 368]
	};
	const QUOTE_TILT = ['-1.2deg', '0.8deg', '-0.6deg'];
</script>

<svelte:head>
	<title>Poppynz — {c.hero.title} {c.hero.titleHighlight}</title>
	<meta name="description" content={c.hero.lead} />
</svelte:head>

<section
	data-section="Hero"
	style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:clamp(32px,5vw,64px);padding:clamp(48px,7vw,80px) clamp(24px,5vw,96px);align-items:center;max-width:1920px;margin:0 auto"
>
	<Deco />
	<div class="hero-copy" style="gap:28px">
		<p class="eyebrow"><span class="dash"></span>{c.hero.eyebrow}</p>
		<h1
			style="font:var(--font-h1);letter-spacing:-.02em;color:#1A3375;text-wrap:balance"
		>
			{c.hero.title}
			<span
				style="color:#EA42B9">{c.hero.titleHighlight}</span
			>
		</h1>
		<p style="font:400 clamp(16px,1.4vw,19px)/1.6 'Inter',sans-serif;color:#444650;max-width:540px">{c.hero.lead}</p>
		<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px;max-width:580px">
			<a href={APP.signUp} class="hero-card l">
				<span class="bubble bubble-40"><i class="las la-search"></i></span>
				<span class="t">{c.hero.cardLeft.title}</span>
				<span class="d">{c.hero.cardLeft.text}</span>
				<span
					class="go"
					style="border-radius:999px;background:#37B5FF;box-shadow:0 10px 24px -10px rgba(55,181,255,.65)"
					>{c.hero.cardLeft.cta} <i class="las la-arrow-right"></i></span
				>
			</a>
			<a href={APP.signUp} class="hero-card r">
				<span class="bubble bubble-40 pink"
					><i
						class="las la-hand-holding-heart"
						style="display:inline-block;transform-origin:70% 90%;animation:wave 3s ease-in-out infinite"
					></i></span
				>
				<span class="t">{c.hero.cardRight.title}</span>
				<span class="d">{c.hero.cardRight.text}</span>
				<span class="go" style="border-radius:8px;background:#1A3375"
					>{c.hero.cardRight.cta} <i class="las la-arrow-right"></i></span
				>
			</a>
		</div>
		<p class="trust"><i class="las la-shield-alt"></i>{c.hero.trust}</p>
	</div>
	<div style="position:relative;height:clamp(320px,45vw,640px)">
		<div
			style="position:absolute;inset:0;border-radius:14px;overflow:hidden;box-shadow:0 28px 60px -30px rgba(0,29,90,.4)"
		>
			<Video
				id="home-hero"
				poster={c.hero.video.poster}
				src={c.hero.video.src}
				page="https://www.pexels.com/video/mom-telling-story-to-her-child-7102352/"
				credit={c.hero.video.credit}
			/>
		</div>
		<div class="float-card">
			<span
				style="display:flex;width:40px;height:40px;align-items:center;justify-content:center;border-radius:999px;background:#37B5FF;color:#fff;font:700 15px 'Inter',sans-serif"
				>{c.hero.floatCard.initial}</span
			>
			<span style="display:flex;flex-direction:column;gap:3px"
				><span style="font:700 15px 'Hanken Grotesk',sans-serif;color:#001E30">{c.hero.floatCard.name}</span><span
					style="font:400 13px 'Inter',sans-serif;color:#444650">{c.hero.floatCard.meta}</span
				></span
			>
			<span class="vetted" style="margin-left:8px"><i class="las la-check-circle"></i>{c.hero.floatCard.vetted}</span>
		</div>
	</div>
</section>

<section data-section="How it works" class="band">
	<div
		class="wrap"
		style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:clamp(32px,5vw,64px);padding:clamp(56px,8vw,96px) clamp(24px,5vw,96px);align-items:start"
	>
		<div class="stack-16" style="max-width:420px">
			<p class="eyebrow">{c.how.eyebrow}</p>
			<h2 class="h2">{c.how.title}</h2>
			<p class="lead">{c.how.lead}</p>
		</div>
		<ol class="span-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px">
			{#each c.steps as step, i (step.n)}
				<li class="step" use:reveal={i * 100}>
					<span class="top"><span class="bubble"><i class="las la-{step.icon}"></i></span><span class="n">{step.n}</span></span>
					<h3 class="h3">{step.title}</h3>
					<p class="body-15">{step.text}</p>
				</li>
			{/each}
		</ol>
	</div>
</section>

<section data-section="Two-way safety" class="sec wrap">
	<div class="stack-16" style="margin-bottom:48px">
		<p class="eyebrow">{c.safety.eyebrow}</p>
		<h2 class="h2">{c.safety.title}</h2>
	</div>
	<div class="grid-cards">
		<div class="panel" use:reveal={0}>
			<span class="bubble bubble-48"><i class="las la-id-card"></i></span>
			<h3 class="h3-lg">{c.safety.helpers.title}</h3>
			<ul class="checks">
				{#each c.safety.helpers.checks as check (check)}
					<li><i class="las la-check"></i>{check}</li>
				{/each}
				<li><i class="las la-plus plus"></i>{c.safety.helpers.optional}</li>
			</ul>
			<div class="credibled"><span class="dot"></span><span>{@html c.safety.helpers.credibled}</span></div>
		</div>
		<div class="panel-navy" use:reveal={120}>
			<span class="bubble-light"><i class="las la-user-shield"></i></span>
			<h3 class="h3-lg" style="color:#fff">{c.safety.reviewed.title}</h3>
			<p style="font:400 15px/1.6 'Inter',sans-serif;color:#B9C6E8">{c.safety.reviewed.p1}</p>
			<p style="font:400 15px/1.6 'Inter',sans-serif;color:#B9C6E8">{c.safety.reviewed.p2}</p>
			<p class="note-light" style="margin-top:auto">
				<i class="las la-lock" style="font-size:16px"></i>{c.safety.reviewed.note}
			</p>
		</div>
		<div class="panel" use:reveal={240}>
			<span class="bubble bubble-48"><i class="las la-home"></i></span>
			<h3 class="h3-lg">{c.safety.families.title}</h3>
			<p style="font:400 15px/1.6 'Inter',sans-serif;color:#444650">{c.safety.families.text}</p>
			<a href={pageUrl('safety', lang())} class="link-arrow" style="margin-top:auto"
				>{c.safety.families.link} <i class="las la-arrow-right"></i></a
			>
		</div>
	</div>
</section>

<section data-section="Services" class="band">
	<div class="sec wrap">
		<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:24px 40px;margin-bottom:40px">
			<div class="stack-16" style="max-width:620px">
				<p class="eyebrow">{c.servicesHeader.eyebrow}</p>
				<h2 class="h2" style="text-wrap:initial">
					{c.servicesHeader.title}
					<i
						class="las la-smile-wink"
						style="display:inline-block;color:#37B5FF;animation:wiggle 2.5s ease-in-out infinite"
					></i>
				</h2>
			</div>
			<p class="body-16" style="max-width:380px">{c.servicesHeader.lead}</p>
		</div>
		<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px">
			{#each c.services as svc, i (svc.file)}
				<a href={APP.signUp} class={['svc', (i + Math.floor(i / 4)) % 2 && 'pink']} use:reveal={(i % 4) * 90}>
					<span class="t">{svc.name}</span>
					<span class="d">{svc.text}</span>
					<img
						class="art"
						src="/assets/services/{svc.file}.webp"
						width={ART[svc.file]?.[0]}
						height={ART[svc.file]?.[1]}
						alt=""
						loading="lazy"
					/>
				</a>
			{/each}
		</div>
	</div>
</section>

<section data-section="Testimonials" class="wrap" style="padding:clamp(56px,8vw,96px) clamp(24px,5vw,96px) 48px">
	<div class="stack-24" style="margin-bottom:40px;max-width:760px">
		<p class="eyebrow">{c.quotesHeader.eyebrow}</p>
		<h2 class="h2-sm">{c.quotesHeader.title}</h2>
		<p class="lead">{c.quotesHeader.note}</p>
	</div>
	<div class="grid-cards">
		{#each c.quotes as quote, i (quote.initial)}
			<figure class="quote" style="transform:rotate({QUOTE_TILT[i]})" use:reveal={i * 120}>
				<blockquote>{quote.text}</blockquote>
				<figcaption><span class="avatar">{quote.initial}</span><span>{quote.who}</span></figcaption>
			</figure>
		{/each}
	</div>
</section>

<section data-section="Neighbourhood" class="wrap" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)">
	<div
		class="card-shadow"
		style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));border-radius:14px;overflow:hidden;background:#fff;border:1.5px solid #D6E2F2"
	>
		<div style="min-height:320px">
			<Photo
				src="https://images.unsplash.com/photo-1658314755707-1fbdf7c40145?auto=format&fit=crop&w=1200&q=80"
				alt={c.neighbourhood.alt}
				credit={c.neighbourhood.credit}
				href="https://unsplash.com/@ageing_better"
			/>
		</div>
		<div class="stack-24" style="padding:clamp(28px,4vw,56px)">
			<p class="eyebrow">{c.neighbourhood.eyebrow}</p>
			<h2 class="h2-sm">{c.neighbourhood.title}</h2>
			<p class="lead">{c.neighbourhood.lead}</p>
			<div style="display:flex;flex-wrap:wrap;gap:10px">
				{#each c.cities as city, i (city)}
					<span class="city"><i class="las la-map-marker" style="animation-delay:-{i * 0.6}s"></i>{city}</span>
				{/each}
				<span
					style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;border:1.5px dashed #C5C6D2;font:500 14px 'Inter',sans-serif;color:#444650;transform:rotate(-2deg)"
					><i class="las la-star" style="color:#EA42B9"></i>{c.neighbourhood.next}</span
				>
			</div>
			<p class="muted-14">{c.neighbourhood.note}</p>
		</div>
	</div>
</section>

<section data-section="Become a helper" class="wrap" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)">
	<div class="grid-2 navy shadow-deep" style="padding:clamp(32px,5vw,64px);border-radius:14px">
		<div class="stack-24">
			<p class="eyebrow-light"><span class="dash"></span>{c.helpers.eyebrow}</p>
			<h2 class="h2-light">
				{c.helpers.title} <span class="accent-pink">{c.helpers.titleAccent}</span>
				{c.helpers.titleTail}
			</h2>
			<p class="lead-light" style="max-width:560px">{c.helpers.lead}</p>
			<div class="btn-row">
				<a href={APP.signUp} class="btn-primary-14">{c.helpers.ctaPrimary}</a>
				<a href={pageUrl('helpers', lang())} class="btn-ghost-light-15">{c.helpers.ctaSecondary}</a>
			</div>
		</div>
		<div style="height:clamp(240px,30vw,340px);border-radius:14px;overflow:hidden">
			<Photo
				src="https://images.unsplash.com/photo-1583468991267-3f068b607ae1?auto=format&fit=crop&w=1000&q=80"
				alt={c.helpers.alt}
				credit={c.helpers.credit}
				href="https://unsplash.com/@awcreativeut"
			/>
		</div>
	</div>
</section>

<section data-section="Final CTA" class="cta band-top">
	<div class="cta-inner">
		<h2 class="h2-cta">{c.cta.title}</h2>
		<p>{c.cta.text}</p>
		<div class="btn-row-center">
			<a href={APP.signUp} class="btn-primary">{c.cta.find}</a>
			<a href={APP.signUp} class="btn-outline">{c.cta.become}</a>
		</div>
	</div>
</section>

<style>
	.hero-card {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 22px;
		border-radius: 12px;
		background: #fff;
		border: 1.5px solid #d6e2f2;
		box-shadow:
			0 1px 3px rgba(0, 29, 90, 0.06),
			0 8px 24px -12px rgba(0, 29, 90, 0.12);
	}
	.hero-card.l:hover {
		border-color: #37b5ff;
		background: #ecf4ff;
		transform: translateY(-4px) rotate(-0.8deg);
	}
	.hero-card.r:hover {
		border-color: #ea42b9;
		background: #fdf1fa;
		transform: translateY(-4px) rotate(0.8deg);
	}
	.bubble.pink {
		background: #fce3f4;
	}
	.bubble.pink i {
		color: #a5106f;
	}
	.hero-card .t {
		font: 700 18px 'Hanken Grotesk',sans-serif;
		color: #1a3375;
	}
	.hero-card .d {
		font: 400 14px/1.5 'Inter',sans-serif;
		color: #444650;
	}
	.hero-card .go {
		display: inline-flex;
		align-self: flex-start;
		align-items: center;
		gap: 8px;
		padding: 10px 18px;
		color: #fff;
		font: 600 14px 'Inter',sans-serif;
	}
	.hero-card .go i {
		display: inline-block;
		animation: bob 2.4s ease-in-out infinite;
	}
	.step {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 28px;
		border-radius: 8px;
		border: 1.5px solid #d6e2f2;
		background: #f7f9ff;
	}
	.step:hover {
		border-color: #8fcdff;
		background: #ecf4ff;
		transform: translateY(-4px) rotate(-0.6deg);
	}
	.step .top {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.step .n {
		font: 700 13px 'Inter',sans-serif;
		letter-spacing: 0.08em;
		color: #005782;
		display: inline-block;
		transform: rotate(6deg);
	}
	.svc {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-height: 320px;
		padding: 24px 24px 0;
		border-radius: 12px;
		border: 1.5px solid #cbe6ff;
		background: #e1f0ff;
		overflow: hidden;
	}
	.svc.pink {
		background: #fce3f4;
		border-color: #f5c9e4;
	}
	.svc:hover {
		border-color: #8fcdff;
		transform: translateY(-4px) rotate(0.6deg);
	}
	.svc.pink:hover {
		border-color: #ea42b9;
	}
	.svc:nth-child(even):hover {
		transform: translateY(-4px) rotate(-0.6deg);
	}
	.svc .t {
		font: 700 21px 'Hanken Grotesk',sans-serif;
		letter-spacing: -0.01em;
		color: #1a3375;
	}
	.svc .d {
		font: 400 14px/1.5 'Inter',sans-serif;
		color: #444650;
		max-width: 30ch;
	}
	.svc .art {
		display: block;
		align-self: flex-end;
		margin: auto -4px -6px 0;
		height: 160px;
		width: auto;
		object-fit: contain;
		filter: drop-shadow(0 6px 10px rgba(0, 29, 90, 0.12));
		transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	/* Idle bob, staggered across the grid; it animates translate, so the hover transform still applies. */
	.svc .art {
		animation: idle-bob 4.5s ease-in-out infinite;
	}
	.svc:nth-child(4n + 2) .art {
		animation-delay: -1.1s;
	}
	.svc:nth-child(4n + 3) .art {
		animation-delay: -2.2s;
	}
	.svc:nth-child(4n + 4) .art {
		animation-delay: -3.3s;
	}
	.svc:hover .art {
		transform: translateY(-4px) scale(1.06) rotate(-1deg);
	}
	.quote {
		display: flex;
		flex-direction: column;
		gap: 20px;
		padding: 32px;
		border-radius: 8px;
		background: #fff;
		border: 1.5px solid #d6e2f2;
		box-shadow:
			0 1px 3px rgba(0, 29, 90, 0.06),
			0 8px 24px -12px rgba(0, 29, 90, 0.12);
		transition: transform 0.3s;
	}
	.quote:hover {
		transform: rotate(0) translateY(-4px) !important;
	}
	.quote blockquote {
		font: 500 italic 22px/1.45 'Hanken Grotesk',sans-serif;
		color: #1a3375;
	}
	.quote figcaption {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: auto;
	}
	.quote figcaption span:last-child {
		font: 400 14px 'Inter',sans-serif;
		color: #444650;
	}
	.city {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 8px 14px;
		border-radius: 999px;
		background: #e1f0ff;
		font: 500 14px 'Inter',sans-serif;
		color: #1a3375;
		transition:
			transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1),
			background 0.2s;
	}
	.city:hover {
		transform: translateY(-3px) rotate(-2deg);
	}
	.city i {
		display: inline-block;
		color: #005782;
		animation: bob 2.4s ease-in-out infinite;
	}
	.float-card {
		position: absolute;
		right: 16px;
		top: 24px;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
		background: #fff;
		border: 1.5px solid #d6e2f2;
		border-radius: 8px;
		box-shadow:
			0 1px 3px rgba(0, 29, 90, 0.06),
			0 8px 24px -12px rgba(0, 29, 90, 0.12);
		pointer-events: none;
		animation: float 5s ease-in-out infinite;
	}
</style>

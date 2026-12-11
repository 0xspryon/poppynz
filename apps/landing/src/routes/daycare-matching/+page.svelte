<script lang="ts">
	import Octo from '#lib/components/Octo.svelte';
	import Deco from '#lib/components/Deco.svelte';
	import DaycareWaitlist from '#lib/components/DaycareWaitlist.svelte';
	import Video from '#lib/components/Video.svelte';
	import { DAYCARE } from '#lib/content/daycare.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { PAGES } from '#lib/site.ts';

	const c = $derived(pick(DAYCARE));
	const title = $derived(`${PAGES.daycare.title[lang()]} — Poppynz`);
	/** The content marks the highlighted word with <em>; the design renders it as the light-blue accent. */
	const daycaresTitle = $derived(c.daycares.title.replace(/<em>(.*?)<\/em>/g, '<span class="accent">$1</span>'));
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={c.hero.lead} />
</svelte:head>

<section
	data-section="Hero"
	style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:64px;padding:clamp(48px,7vw,80px) clamp(24px,5vw,96px);align-items:center"
>
	<Deco />
	<div class="hero-copy" style="gap:24px">
		<p class="eyebrow"><span class="dash"></span>{c.hero.eyebrow}</p>
		<h1
			style="font:var(--font-h1);letter-spacing:-.02em;color:#1A3375;text-wrap:balance"
		>
			{c.hero.title}
		</h1>
		<p style="font:400 19px/1.6 'Inter',sans-serif;color:#444650;max-width:540px">{c.hero.lead}</p>
		<div class="btn-row">
			<a href="#waitlist" class="btn-primary-15">{c.hero.primary}</a>
			<a href="#waitlist-daycare" class="btn-outline-14">{c.hero.secondary}</a>
		</div>
		<p class="trust" style="align-items:center;line-height:normal"><i class="las la-shield-alt"></i>{c.hero.trust}</p>
	</div>
	<div style="height:clamp(320px,42vw,560px);border-radius:14px;overflow:hidden;box-shadow:0 28px 60px -30px rgba(0,29,90,.4)">
		<Video
			id="dc-hero"
			poster="https://images.pexels.com/videos/8612324/pexels-photo-8612324.jpeg?auto=compress&w=1260"
			src={c.hero.video.src}
			page="https://www.pexels.com/video/woman-reading-a-book-to-the-children-8612324/"
			credit={c.hero.video.credit}
		/>
	</div>
</section>

<section data-section="For families" class="band" style="padding:clamp(56px,8vw,96px) clamp(24px,5vw,96px)">
	<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:64px;align-items:start">
		<div class="stack-16">
			<p class="eyebrow">{c.families.eyebrow}</p>
			<h2 class="h2" style="text-wrap:initial">{c.families.title}</h2>
			<p class="lead">{c.families.lead}</p>
		</div>
		<ol style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:20px">
			{#each c.families.steps as step (step.n)}
				<li class="dstep">
					<span style="display:flex;justify-content:space-between;align-items:center"
						><span class="bubble bubble-tint"><i class="las la-{step.icon}"></i></span><span class="n">{step.n}</span></span
					>
					<h3 class="h3">{step.title}</h3>
					<p class="body-15">{step.text}</p>
				</li>
			{/each}
		</ol>
	</div>
</section>

<section
	data-section="Notification"
	style="padding:clamp(56px,8vw,96px) clamp(24px,5vw,96px);display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:64px;align-items:center"
>
	<div style="display:flex;justify-content:center">
		<div
			class="shadow-deep"
			style="width:440px;max-width:100%;display:flex;flex-direction:column;gap:16px;padding:24px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2"
		>
			<div style="display:flex;align-items:center;justify-content:space-between">
				<span class="chip chip-req" style="display:inline-flex;align-items:center;gap:6px;transform:rotate(-3deg)"
					><i
						class="las la-bell"
						style="display:inline-block;transform-origin:top center;animation:wiggle 1.2s ease-in-out infinite"
					></i>{c.notify.card.chip}</span
				><span style="font:400 13px 'Inter',sans-serif;color:#444650">{c.notify.card.time}</span>
			</div>
			<h3 style="font:700 22px 'Hanken Grotesk',sans-serif;letter-spacing:-.01em;color:#1A3375">{c.notify.card.title}</h3>
			<ul style="display:flex;flex-direction:column;gap:8px;font:400 15px 'Inter',sans-serif;color:#001E30">
				{#each c.notify.card.rows as row (row.icon)}
					<li style="display:flex;gap:10px">
						<i class="las la-{row.icon}" style="color:#005782;font-size:18px"></i>{row.text}
					</li>
				{/each}
			</ul>
			<!-- A mock notification: the button is decorative, so it is not a link. -->
			<span
				style="align-self:flex-start;padding:11px 20px;border-radius:999px;background:#37B5FF;color:#fff;font:600 14px 'Inter',sans-serif;box-shadow:0 10px 24px -10px rgba(55,181,255,.65)"
				>{c.notify.card.cta}</span
			>
		</div>
	</div>
	<div class="stack-20">
		<p class="eyebrow">{c.notify.eyebrow}</p>
		<h2 class="h2-sm" style="text-wrap:initial">{c.notify.title}</h2>
		<p class="lead">{c.notify.lead}</p>
		<p style="font:400 15px/1.6 'Inter',sans-serif;color:#444650">{c.notify.note}</p>
	</div>
</section>

<section id="daycares" data-section="For daycares" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)">
	<div
		class="navy shadow-deep"
		style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:64px;align-items:center;padding:clamp(32px,5vw,64px);border-radius:14px"
	>
		<div class="stack-24">
			<p class="eyebrow-light"><span class="dash"></span>{c.daycares.eyebrow}</p>
			<h2 class="h2-light">{@html daycaresTitle}</h2>
			<p class="lead-light" style="max-width:520px">{c.daycares.lead}</p>
			<a href="#waitlist-daycare" class="btn-primary-14" style="align-self:flex-start">{c.daycares.cta}</a>
		</div>
		<ul style="display:flex;flex-direction:column;gap:12px">
			{#each c.daycares.rows as row (row.n)}
				<li class="row-dark">
					<span class="num-light">{row.n}</span><span style="font:400 16px 'Inter',sans-serif;color:#fff">{row.text}</span>
				</li>
			{/each}
			<li class="row-dark" style="align-items:flex-end;padding-bottom:0;overflow:hidden">
				<img
					src="/assets/illustrations/providers.webp"
					width="285"
					height="400"
					alt=""
					loading="lazy"
					class="help-art"
					style="flex:none;height:96px;width:auto;margin-bottom:-2px"
				/><span class="help" style="font:400 15px/1.5 'Inter',sans-serif;color:#B9C6E8;padding:14px 0">{@html c.daycares.help}</span>
			</li>
		</ul>
	</div>
</section>

<DaycareWaitlist c={c.waitlist} />

<section data-section="Final CTA" class="cta band-top">
	<div class="cta-inner" style="max-width:720px">
		<Octo />
		<h2 style="font:var(--font-cta);letter-spacing:-.02em;color:#1A3375">{c.cta.title}</h2>
		<p>{c.cta.text}</p>
		<div class="btn-row-center">
			<a href="#waitlist" class="btn-primary">{c.cta.primary}</a>
			<a href="#waitlist-daycare" class="btn-outline">{c.cta.secondary}</a>
		</div>
	</div>
</section>

<style>
	.dstep {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 28px;
		border-radius: 8px;
		border: 1.5px solid #d6e2f2;
		background: #f7f9ff;
	}
	.dstep:hover {
		border-color: #8fcdff;
		background: #ecf4ff;
		transform: translateY(-4px) rotate(-0.6deg);
	}
	.dstep .n {
		font: 700 13px 'Inter',sans-serif;
		letter-spacing: 0.08em;
		color: #005782;
		display: inline-block;
		padding: 3px 8px;
		border-radius: 999px;
		background: #e1f0ff;
		transform: rotate(6deg);
	}
	/* The support address inside the content's help text. */
	.help {
		min-width: 0;
	}
	/* The address moves to its own line, whole, rather than running past the card. */
	.help :global(a) {
		display: inline-block;
		color: #fff;
		font-weight: 600;
	}
	/* On phones the illustration leaves the text too narrow for the address: drop it. */
	@media (max-width: 479.98px) {
		.help-art {
			display: none;
		}
	}
</style>

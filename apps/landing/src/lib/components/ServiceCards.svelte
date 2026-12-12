<script lang="ts">
	/** The eight service cards (childcare to small errands): what a helper can
	 * do for a family. On the home page and the For families page. */
	import { HOME } from '#lib/content/home.ts';
	import { RESPITE } from '#lib/content/respite.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { reveal } from '#lib/reveal.ts';
	import { APP, pageUrl } from '#lib/site.ts';

	interface Props {
		/** Without the blue band, for a page whose section above already has one. */
		plain?: boolean;
	}

	let { plain = false }: Props = $props();
	const c = $derived(pick(HOME));
	const respite = $derived(pick(RESPITE).card);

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
</script>

<section data-section="Services" class={plain ? undefined : 'band'}>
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
		<a href={pageUrl('respite', lang())} class="respite" use:reveal={90}>
			<span class="t">{respite.title}</span>
			<span class="d">{respite.text}</span>
			<span class="go">{respite.link} <i class="las la-arrow-right" aria-hidden="true"></i></span>
		</a>
	</div>
</section>

<style>
	.respite {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px 28px;
		margin-top: 16px;
		padding: 24px;
		border-radius: 12px;
		border: 1.5px solid #f5c9e4;
		background: #fce3f4;
	}
	.respite:hover {
		border-color: #ea42b9;
	}
	.respite .t {
		font: 700 21px 'Hanken Grotesk',sans-serif;
		color: #1a3375;
	}
	.respite .d {
		flex: 1 1 280px;
		font: 400 15px/1.5 'Inter',sans-serif;
		color: #444650;
	}
	.respite .go {
		font: 600 15px 'Inter',sans-serif;
		color: #1a3375;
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
</style>

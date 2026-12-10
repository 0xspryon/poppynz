<script lang="ts">
	/** The FAQ band: one question open at a time, the first open by default. */
	type Props = { eyebrow: string; title: string; note: string; faqs: { q: string; a: string }[] };
	let { eyebrow, title, note, faqs }: Props = $props();

	let open = $state<number | null>(0);
</script>

<section id="faq" class="band-top" data-section="FAQ">
	<div
		class="sec wrap"
		style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:clamp(32px,5vw,64px);align-items:start"
	>
		<div class="faq-head">
			<p class="eyebrow">{eyebrow}</p>
			<h2 class="h2" style="text-wrap:initial">{title}</h2>
			<p class="body-16">{@html note}</p>
		</div>
		<div class="faq-list">
			{#each faqs as faq, i (i)}
				<div class={['faq', open === i && 'open']}>
					<button type="button" aria-expanded={open === i} onclick={() => (open = open === i ? null : i)}
						>{faq.q}<i class={['las', open === i ? 'la-minus' : 'la-plus']}></i></button
					>
					<p>{@html faq.a}</p>
				</div>
			{/each}
		</div>
	</div>
</section>

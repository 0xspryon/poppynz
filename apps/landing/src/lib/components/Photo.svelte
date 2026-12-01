<script lang="ts">
	/** An Unsplash photo with the attribution overlay the design's image slot renders. */
	type Props = {
		src: string;
		alt: string;
		/** "Photo by <name> on Unsplash" (or "Photo de <name> sur Unsplash"). */
		credit: string;
		/** The photographer's Unsplash profile. */
		href?: string;
		shape?: 'rect' | 'circle';
		/** Drops the links: a photo inside a card <a> must not nest links. */
		plain?: boolean;
		/** Keeps the credit for screen readers and as a tooltip only, for tiny slots such as avatars. */
		hideCredit?: boolean;
	};
	let { src, alt, credit, href, shape = 'rect', plain = false, hideCredit = false }: Props = $props();

	const match = $derived(/^(Photo by|Photo de) (.+) (on|sur) Unsplash$/.exec(credit));
	const ref = (u: string) => u + (u.includes('?') ? '&' : '?') + 'utm_source=poppynz&utm_medium=referral';
</script>

<figure class={['img-slot', shape === 'circle' && 'circle']} title={hideCredit ? credit : undefined}>
	<img {src} {alt} loading="lazy" />
	{#if hideCredit}
		<span class="credit sr-only">{credit}</span>
	{:else if match && href && !plain}
		<span class="credit"
			>{match[1]} <a href={ref(href)} target="_blank" rel="noopener noreferrer">{match[2]}</a>
			{match[3]}
			<a href={ref('https://unsplash.com/')} target="_blank" rel="noopener noreferrer">Unsplash</a></span
		>
	{:else}
		<span class="credit">{credit}</span>
	{/if}
</figure>

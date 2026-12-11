<script lang="ts">
	/** The Poppynz octopus, bobbing with its umbrella twirling: a small, memorable brand moment at the end
	 * of a page and in the footer. Decorative only. */
	import OctoMark from './OctoMark.svelte';

	interface Props {
		size?: number;
		/** Peeks up from behind the element below it instead of standing. */
		peek?: boolean;
	}

	let { size = 72, peek = false }: Props = $props();
</script>

<span class={['octo', peek && 'peek']} style:--size="{size}px" aria-hidden="true">
	<span class="body"><OctoMark /></span>
</span>

<style>
	.octo {
		display: inline-block;
		width: var(--size);
		height: var(--size);
		animation: idle-bob 4s ease-in-out infinite;
	}
	.octo .body {
		display: block;
		width: 100%;
		height: 100%;
		transform-origin: 50% 90%;
		filter: drop-shadow(0 6px 10px rgba(0, 29, 90, 0.15));
		transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.octo:hover .body {
		transform: rotate(-12deg) scale(1.12);
	}
	.peek {
		margin-bottom: calc(var(--size) * -0.3);
	}
	@media (prefers-reduced-motion: reduce) {
		.octo,
		.octo .body {
			animation: none;
		}
	}
</style>

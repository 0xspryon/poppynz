<script lang="ts">
	/** Stands in for GiftShell in gift.mount.test.ts: the page without its frame. */
	import type { Snippet } from 'svelte';

	let { children }: { title: string; children: Snippet } = $props();
</script>

{@render children()}

<script lang="ts">
	interface Props {
		/** 'dark' renders for navy backgrounds, 'light' for light surfaces. */
		tone?: 'dark' | 'light';
	}

	let { tone = 'light' }: Props = $props();
</script>

<!-- The same octopus mark as the landing site (poppynz.com) and the favicon. -->
<span
	class="inline-flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight
		{tone === 'dark' ? 'text-secondary-content' : 'text-secondary'}"
>
	<img src="/logo-mark.svg" alt="" class="size-8 shrink-0 object-contain" />
	poppynz
</span>

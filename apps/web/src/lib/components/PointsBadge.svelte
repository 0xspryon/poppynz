<script lang="ts">
	/** The member's points, always in view at the top right; opens the Points
	 * page. Re-reads after every navigation, and takes the balance the Points
	 * page reads (after a reward is requested), so spending or earning shows
	 * up without a reload. Hidden until the balance has loaded. */
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { getPoints } from '$lib/api/points';
	import { m } from '$lib/paraglide/messages';
	import { formatPoints, onBalanceRead } from '$lib/points';

	interface Props {
		href: string;
		/** The mobile header has room for the number only. */
		compact?: boolean;
	}

	let { href, compact = false }: Props = $props();
	let balance = $state<number | null>(null);

	async function load() {
		const result = await getPoints();
		if (result.ok) balance = result.data.balance;
	}

	afterNavigate(() => {
		void load();
	});

	onMount(() => onBalanceRead((latest) => (balance = latest)));
</script>

{#if balance !== null}
	<a
		{href}
		class="inline-flex items-center gap-1.5 rounded-full border border-card-border bg-base-100 px-3
			py-1.5 text-sm font-semibold text-base-content shadow-sm transition-colors
			hover:border-primary"
		aria-label={m.points_badge_aria({ points: formatPoints(balance) })}
		data-testid="points-badge"
	>
		<i class="las la-star text-base text-primary" aria-hidden="true"></i>
		<span>{formatPoints(balance)}</span>
		{#if !compact}
			<span class="font-normal text-base-content-muted">{m.points_badge_label()}</span>
		{/if}
	</a>
{/if}

<script lang="ts">
	import { resolve } from '$app/paths';
	import PointsPanel from '$lib/components/PointsPanel.svelte';
	import { m } from '$lib/paraglide/messages';
</script>

<svelte:head>
	<title>{m.points_page_title()}</title>
</svelte:head>

<PointsPanel inviteHref={resolve('/service-provider/referrals')} />

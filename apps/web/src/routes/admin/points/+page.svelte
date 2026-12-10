<script lang="ts">
	import PointsRequestsQueue from '$lib/components/admin/PointsRequestsQueue.svelte';
	import { m } from '$lib/paraglide/messages';
</script>

<svelte:head>
	<title>{m.admin_points_page_title()}</title>
</svelte:head>

<PointsRequestsQueue />

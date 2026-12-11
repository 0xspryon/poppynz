<script lang="ts">
	import MajordomoBoard from '$lib/components/admin/MajordomoBoard.svelte';
	import { m } from '$lib/paraglide/messages';
</script>

<svelte:head>
	<title>{m.admin_majordomo_page_title()}</title>
</svelte:head>

<MajordomoBoard />

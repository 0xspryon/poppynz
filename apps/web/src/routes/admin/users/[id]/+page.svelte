<script lang="ts">
	import { page } from '$app/state';
	import UserDetails from '$lib/components/admin/UserDetails.svelte';
	import { m } from '$lib/paraglide/messages';

	const userId = $derived(page.params.id ?? '');
</script>

<svelte:head>
	<title>{m.admin_users_details_page_title()}</title>
</svelte:head>

{#key userId}
	<UserDetails {userId} />
{/key}

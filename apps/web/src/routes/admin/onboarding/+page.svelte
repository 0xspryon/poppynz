<script lang="ts">
	import OnboardingBoard from '$lib/components/admin/OnboardingBoard.svelte';
	import { m } from '$lib/paraglide/messages';
</script>

<svelte:head>
	<title>{m.admin_onboarding_page_title()}</title>
</svelte:head>

<OnboardingBoard />

<script lang="ts">
	/** Where a reminder's unsubscribe link lands. No sign-in needed. It takes a
	 * click, because mail scanners open links on their own. */
	import { page } from '$app/state';
	import { unsubscribeFromReminders } from '$lib/api/unsubscribe';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import LangToggle from '$lib/components/LangToggle.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let busy = $state(false);
	let done = $state(false);

	async function unsubscribe() {
		if (busy) return;
		busy = true;
		const result = await unsubscribeFromReminders(page.params.token ?? '');
		if (result.ok) {
			done = true;
		} else {
			toast.error(
				result.error.code === 'UNSUBSCRIBE_LINK_INVALID'
					? m.unsubscribe_error_invalid()
					: m.common_error_generic()
			);
		}
		busy = false;
	}
</script>

<svelte:head>
	<title>{m.unsubscribe_page_title()}</title>
	<meta name="robots" content="noindex" />
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<main class="mx-auto flex min-h-screen max-w-lg flex-col px-gutter py-9">
	<div class="flex items-center justify-between">
		<BrandMark />
		<LangToggle />
	</div>
	<div class="my-auto py-12">
		<h1 class="font-display text-3xl font-bold text-base-content">
			{done ? m.unsubscribe_done_title() : m.unsubscribe_title()}
		</h1>
		<p class="mt-3 text-base leading-relaxed text-base-content-muted" aria-live="polite">
			{done ? m.unsubscribe_done_body() : m.unsubscribe_body()}
		</p>
		{#if !done}
			<button type="button" class="btn mt-6 btn-primary" disabled={busy} onclick={unsubscribe}>
				{#if busy}<span class="loading loading-spinner loading-sm"></span>{/if}
				{m.unsubscribe_button()}
			</button>
		{/if}
	</div>
</main>

<ToastHost />

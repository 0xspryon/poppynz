<script lang="ts">
	/** Where the giver's email link lands. It takes a click, because mail
	 * scanners open links on their own; nothing is sent before it. */
	import { page } from '$app/state';
	import { confirmGift } from '$lib/api/gift-pledges';
	import GiftShell from '$lib/components/GiftShell.svelte';
	import { formatDate } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let busy = $state(false);
	let done = $state<{ recipientName: string; deliverOn: string | null } | null>(null);

	async function confirm() {
		if (busy) return;
		busy = true;
		const result = await confirmGift(page.params.token ?? '');
		busy = false;
		if (result.ok) done = result.data;
		else {
			toast.error(
				result.error.code === 'GIFT_PLEDGE_NOT_FOUND'
					? m.gift_link_invalid()
					: result.error.code === 'GIFT_PLEDGE_CLOSED'
						? m.gift_link_closed()
						: m.common_error_generic()
			);
		}
	}
</script>

<GiftShell title={m.gift_confirm_page_title()}>
	<div class="my-auto py-12" aria-live="polite">
		<h1 class="font-display text-3xl font-bold text-base-content">
			{done ? m.gift_confirm_done_title() : m.gift_confirm_title()}
		</h1>
		<p class="mt-3 text-base leading-relaxed text-base-content-muted">
			{#if done?.deliverOn}
				{m.gift_confirm_done_dated({
					name: done.recipientName,
					date: formatDate(`${done.deliverOn}T12:00:00`)
				})}
			{:else if done}
				{m.gift_confirm_done_now({ name: done.recipientName })}
			{:else}
				{m.gift_confirm_body()}
			{/if}
		</p>
		{#if done}
			<p class="mt-3 text-base leading-relaxed text-base-content-muted">
				{m.gift_confirm_done_pay()}
			</p>
		{:else}
			<button
				type="button"
				class="btn mt-6 btn-primary"
				disabled={busy}
				onclick={confirm}
				data-testid="gift-confirm"
			>
				{#if busy}<span class="loading loading-spinner loading-sm"></span>{/if}
				{m.gift_confirm_button()}
			</button>
		{/if}
	</div>
</GiftShell>

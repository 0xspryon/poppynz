<script lang="ts">
	/** Admin → Gift pledges (Kay, 2026-12-11): who pledged what, where help is
	 * wanted, and whether a helper was found. No money has been paid for any of
	 * these. */
	import { onMount } from 'svelte';
	import { listGiftPledges, setGiftStatus, type AdminGift } from '$lib/api/gift-pledges';
	import { formatDate } from '$lib/date';
	import { giftAmount, giftNeedLabel } from '$lib/gift';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let gifts = $state<Array<AdminGift> | null>(null);

	const STATUS: Record<AdminGift['status'], () => string> = {
		open: m.admin_gifts_status_open,
		helper_found: m.admin_gifts_status_helper_found,
		closed: m.admin_gifts_status_closed
	};
	const open = $derived((gifts ?? []).filter((gift) => gift.status !== 'closed'));
	/** Where help is wanted: the first half of each postal code, busiest first. */
	const areas = $derived.by(() => {
		const counts: Record<string, number> = {};
		for (const gift of open) {
			if (gift.status !== 'open' || !gift.postalCode) continue;
			const area = gift.postalCode.slice(0, 3);
			counts[area] = (counts[area] ?? 0) + 1;
		}
		return Object.entries(counts).sort((a, b) => b[1] - a[1]);
	});

	onMount(() => {
		void listGiftPledges().then((result) => {
			if (result.ok) gifts = result.data.gifts;
			else toast.error(m.admin_gifts_error());
		});
	});

	async function changeStatus(gift: AdminGift, select: HTMLSelectElement) {
		const status = select.value as AdminGift['status'];
		// One save per gift at a time, so the select never shows a status the
		// server doesn't have.
		select.disabled = true;
		const result = await setGiftStatus(gift.id, status);
		select.disabled = false;
		if (!result.ok) {
			// Nothing was saved: the select goes back to the status it still has.
			select.value = gift.status;
			toast.error(m.admin_gifts_error());
			return;
		}
		gifts = (gifts ?? []).map((row) => (row.id === gift.id ? { ...row, status } : row));
		toast.success(m.admin_gifts_saved());
	}
</script>

<svelte:head><title>{m.admin_gifts_page_title()}</title></svelte:head>

<div class="mx-auto max-w-4xl">
	<h1 class="text-2xl font-bold text-base-content lg:text-[26px]">{m.nav_admin_gifts()}</h1>
	<p class="mt-1 mb-6 text-sm text-base-content-muted">{m.admin_gifts_intro()}</p>

	{#if gifts === null}
		<span class="loading loading-lg loading-spinner text-primary"></span>
	{:else if gifts.length === 0}
		<p class="rounded-xl border border-card-border bg-base-100 p-6 text-sm text-base-content-muted">
			{m.admin_gifts_empty()}
		</p>
	{:else}
		<p class="mb-4 text-sm text-base-content" data-testid="gift-totals">
			{m.admin_gifts_total({
				count: open.length,
				amount: giftAmount(open.reduce((sum, gift) => sum + gift.amountCents, 0))
			})}
		</p>
		{#if areas.length > 0}
			<div class="mb-5 flex flex-wrap items-center gap-2 text-sm" data-testid="gift-areas">
				<span class="font-semibold text-base-content">{m.admin_gifts_areas()}</span>
				{#each areas as [area, count] (area)}
					<span class="rounded-full bg-base-300 px-3 py-1 text-xs font-semibold"
						>{area} · {count}</span
					>
				{/each}
			</div>
		{/if}
		<ul class="flex flex-col gap-3">
			{#each gifts as gift (gift.id)}
				<li class="rounded-xl border border-card-border bg-base-100 p-5">
					<div class="flex flex-wrap items-start justify-between gap-3">
						<div class="min-w-0">
							<div class="font-semibold text-base-content">
								{m.admin_gifts_row({
									amount: giftAmount(gift.amountCents),
									from: gift.giverName,
									to: gift.recipientName
								})}
							</div>
							<div class="text-xs break-words text-base-content-muted">
								{gift.giverEmail} → {gift.recipientEmail}
							</div>
							<div class="mt-1 text-xs text-base-content-muted">
								{#if gift.deliveredAt}
									{m.admin_gifts_sent({ date: formatDate(gift.deliveredAt) })}
								{:else if gift.deliveryFailedAt}
									<span class="font-semibold text-error" data-testid="gift-delivery-failed"
										>{m.admin_gifts_delivery_failed()}</span
									>
								{:else if gift.deliverOn}
									{m.admin_gifts_sends({ date: formatDate(`${gift.deliverOn}T12:00:00`) })}
								{:else}
									{m.admin_gifts_sending()}
								{/if}
							</div>
						</div>
						<select
							class="select w-auto select-sm"
							aria-label={m.admin_gifts_status_label({ name: gift.recipientName })}
							value={gift.status}
							onchange={(event) => void changeStatus(gift, event.currentTarget)}
						>
							{#each Object.entries(STATUS) as [value, label] (value)}
								<option {value}>{label()}</option>
							{/each}
						</select>
					</div>
					{#if gift.needsSharedAt}
						<p class="mt-3 rounded-lg bg-base-200 p-3 text-sm text-base-content">
							<strong>{gift.postalCode}</strong> · {(gift.needs ?? [])
								.map(giftNeedLabel)
								.join(', ')}
							{#if gift.needsNote}
								<span class="mt-1 block text-base-content-muted">{gift.needsNote}</span>
							{/if}
						</p>
					{:else}
						<p class="mt-3 text-xs text-outline">{m.admin_gifts_no_needs()}</p>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<script lang="ts">
	/** The recipient's gift certificate, clearly a pledge, and the two things we
	 * need to find them a helper: their area and what would help. */
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		getGift,
		GIFT_NEEDS,
		shareGiftNeeds,
		type Gift,
		type GiftNeed
	} from '$lib/api/gift-pledges';
	import GiftShell from '$lib/components/GiftShell.svelte';
	import { giftAmount, giftNeedLabel, giftOccasionLabel } from '$lib/gift';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	const token = $derived(page.params.token ?? '');
	let gift = $state<Gift | null>(null);
	/** Why there is no certificate to show: the link is unknown, the gift was
	 * closed (or the link ran out), or loading failed and can be tried again. */
	let problem = $state<'invalid' | 'closed' | 'failed' | null>(null);
	let postalCode = $state('');
	let needs = $state<Array<GiftNeed>>([]);
	let note = $state('');
	let busy = $state(false);

	const DESIGN: Record<Gift['design'], string> = {
		sky: 'border-[#8fcdff] bg-[#e1f0ff]',
		magenta: 'border-[#ea42b9] bg-[#fce3f4]',
		sunshine: 'border-[#f5c542] bg-[#fff6d9]'
	};

	async function load(current: string) {
		problem = null;
		const result = await getGift(current);
		if (current !== token) return;
		if (result.ok) gift = result.data;
		else if (result.error.code === 'GIFT_PLEDGE_NOT_FOUND') problem = 'invalid';
		else if (result.error.code === 'GIFT_PLEDGE_CLOSED') problem = 'closed';
		// A network or server failure says nothing about the link.
		else problem = 'failed';
	}

	$effect(() => {
		void load(token);
	});

	async function share(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		if (needs.length === 0) {
			toast.error(m.gift_needs_pick_one());
			return;
		}
		busy = true;
		const result = await shareGiftNeeds(token, {
			postalCode: postalCode.trim(),
			needs,
			note: note.trim() || null
		});
		busy = false;
		if (result.ok) gift = result.data;
		else if (result.error.code === 'GIFT_PLEDGE_CLOSED') {
			gift = null;
			problem = 'closed';
		} else {
			toast.error(
				result.error.code === 'INVALID_GIFT_PLEDGE'
					? m.gift_needs_invalid()
					: m.common_error_generic()
			);
		}
	}
</script>

<GiftShell title={m.gift_page_title()}>
	{#if problem === 'failed'}
		<div role="alert" class="my-auto" data-testid="gift-load-failed">
			<p class="text-base text-base-content">{m.gift_load_failed()}</p>
			<button type="button" class="btn mt-4 btn-primary" onclick={() => void load(token)}>
				{m.common_retry()}
			</button>
		</div>
	{:else if problem !== null}
		<p role="alert" class="my-auto text-base text-base-content" data-testid="gift-{problem}">
			{problem === 'closed' ? m.gift_link_closed() : m.gift_link_invalid()}
		</p>
	{:else if gift === null}
		<div class="my-auto flex justify-center">
			<span class="loading loading-lg loading-spinner text-primary"></span>
		</div>
	{:else}
		<article
			class="rounded-2xl border-2 p-7 text-center text-[#1a3375] [print-color-adjust:exact] {DESIGN[
				gift.design
			]}"
			data-testid="gift-certificate"
		>
			<img src="/email/logo-mark.png" alt="" width="64" height="66" class="mx-auto" />
			<p class="mt-3 text-xs font-semibold tracking-[0.12em] uppercase">
				{giftOccasionLabel(gift.occasion)}
			</p>
			<h1 class="mt-1 font-display text-3xl font-bold">
				{m.gift_certificate_title({ name: gift.recipientName })}
			</h1>
			<p class="mt-3 font-display text-5xl font-bold">{giftAmount(gift.amountCents)}</p>
			<p class="mt-2 text-sm">{m.gift_certificate_towards()}</p>
			{#if gift.message}
				<p class="mt-5 text-base whitespace-pre-line italic">“{gift.message}”</p>
			{/if}
			<p class="mt-3 text-base font-semibold">
				{m.gift_certificate_from({ name: gift.giverName })}
			</p>
			<p class="mt-5 border-t border-current/20 pt-4 text-xs leading-relaxed">
				{m.gift_certificate_pledge({ name: gift.giverName })}
			</p>
		</article>
		<button
			type="button"
			class="btn self-center btn-ghost btn-sm print:hidden"
			onclick={() => window.print()}
		>
			<i class="las la-print" aria-hidden="true"></i>
			{m.gift_print()}
		</button>

		{#if gift.needsShared}
			<section
				class="rounded-xl border border-card-border bg-base-100 p-6 print:hidden"
				data-testid="gift-needs-done"
			>
				<h2 class="font-display text-lg font-bold text-base-content">
					{m.gift_needs_done_title()}
				</h2>
				<p class="mt-1 text-sm leading-relaxed text-base-content-muted">
					{m.gift_needs_done_body()}
				</p>
				<a
					href={`${resolve('/auth/sign-up')}?role=family`}
					class="btn mt-4 btn-primary"
					data-sveltekit-reload>{m.gift_needs_join()}</a
				>
			</section>
		{:else}
			<form
				class="rounded-xl border border-card-border bg-base-100 p-6 print:hidden"
				onsubmit={share}
				data-testid="gift-needs"
			>
				<h2 class="font-display text-lg font-bold text-base-content">{m.gift_needs_title()}</h2>
				<p class="mt-1 text-sm text-base-content-muted">
					{m.gift_needs_private({ name: gift.giverName })}
				</p>
				<label class="mt-4 block">
					<span class="text-sm font-semibold text-base-content">{m.gift_needs_postal()}</span>
					<input
						class="input mt-1 w-40 uppercase"
						required
						maxlength="7"
						autocomplete="postal-code"
						placeholder="L5B 1M4"
						bind:value={postalCode}
					/>
				</label>
				<fieldset class="mt-4">
					<legend class="text-sm font-semibold text-base-content">{m.gift_needs_kinds()}</legend>
					<div class="mt-2 grid gap-2 sm:grid-cols-2">
						{#each GIFT_NEEDS as need (need)}
							<label class="flex cursor-pointer items-center gap-2 text-sm">
								<input
									type="checkbox"
									class="checkbox checkbox-sm"
									value={need}
									bind:group={needs}
								/>
								{giftNeedLabel(need)}
							</label>
						{/each}
					</div>
				</fieldset>
				<label class="mt-4 block">
					<span class="text-sm font-semibold text-base-content">{m.gift_needs_note()}</span>
					<textarea class="textarea mt-1 w-full" rows="3" maxlength="500" bind:value={note}
					></textarea>
				</label>
				<button type="submit" class="btn mt-4 btn-primary" disabled={busy}>
					{m.gift_needs_submit()}
				</button>
			</form>
		{/if}
	{/if}
</GiftShell>

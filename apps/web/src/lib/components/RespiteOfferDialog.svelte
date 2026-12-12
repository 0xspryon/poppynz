<script lang="ts">
	/** A helper opts in to respite care: their rate and their experience in
	 * their own words, reviewed by our team before families see it. */
	import type { CatalogueItem } from '$lib/api/service-catalogue';
	import { centsToDollars, dollarsToCents, formatMoney } from '$lib/money';
	import { m } from '$lib/paraglide/messages';

	interface Props {
		item: CatalogueItem;
		/** Editing an existing offer: its words and rate. */
		experience?: string;
		rateCents?: number;
		busy?: boolean;
		/** Families can see this offer now: new wording hides it until our team
		 * approves it again, and the helper is told before sending. */
		listed?: boolean;
		/** The helper's commission on respite care, in percent; the worked
		 * example is left out until it is known. */
		commissionPercent?: number | null;
		onsubmit: (input: { experience: string; hourlyRateCents: number }) => void;
		oncancel: () => void;
	}
	let {
		item,
		experience = '',
		rateCents,
		busy = false,
		listed = false,
		commissionPercent = null,
		onsubmit,
		oncancel
	}: Props = $props();

	/** The worked example under the rate: what is kept and earned on $80. */
	const EXAMPLE_CENTS = 8000;
	const exampleCommission = $derived(
		commissionPercent === null ? null : Math.round((EXAMPLE_CENTS * commissionPercent) / 100)
	);

	const MIN = 20;
	// svelte-ignore state_referenced_locally
	let text = $state(experience);
	// svelte-ignore state_referenced_locally
	let rate = $state(centsToDollars(rateCents ?? item.baseHourlyRateCents));
	const cents = $derived(dollarsToCents(rate));
	const rateOk = $derived(cents !== null && cents >= item.baseHourlyRateCents);
	const canSend = $derived(text.trim().length >= MIN && rateOk && !busy);
	// svelte-ignore state_referenced_locally
	const original = experience.trim();
	const rewordsListed = $derived(listed && text.trim() !== original);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (canSend && cents !== null) onsubmit({ experience: text.trim(), hourlyRateCents: cents });
	}
</script>

<div class="modal modal-open" role="dialog" aria-modal="true" aria-labelledby="respite-offer-title">
	<form class="modal-box max-w-lg" onsubmit={submit}>
		<h2 id="respite-offer-title" class="font-display text-lg font-bold text-base-content">
			{m.respite_offer_title()}
		</h2>
		<p class="mt-1 text-sm text-base-content-muted">{m.respite_offer_intro()}</p>
		<label class="mt-4 block">
			<span class="text-sm font-semibold text-base-content">{m.respite_offer_experience()}</span>
			<textarea
				class="textarea mt-1 w-full"
				rows="5"
				maxlength="1000"
				placeholder={m.respite_offer_experience_hint()}
				bind:value={text}
				data-testid="respite-experience"
			></textarea>
			<span class="mt-1 block text-xs text-base-content-muted">
				{m.respite_offer_self_reported()}
			</span>
			{#if rewordsListed}
				<span
					class="mt-1 block text-xs font-semibold text-warning"
					data-testid="respite-offer-edit-warning"
				>
					{m.respite_offer_edit_warning()}
				</span>
			{/if}
		</label>
		<label class="mt-3 block">
			<span class="text-sm font-semibold text-base-content">{m.provider_services_your_rate()}</span>
			<input class="input mt-1 w-32" inputmode="decimal" bind:value={rate} />
			{#if !rateOk}
				<span class="mt-1 block text-xs text-error">
					{m.provider_services_rate_below_floor({ amount: formatMoney(item.baseHourlyRateCents) })}
				</span>
			{/if}
		</label>
		{#if exampleCommission !== null}
			<p
				class="mt-3 rounded-lg bg-info-content/40 p-3 text-xs text-base-content"
				data-testid="respite-offer-fee"
			>
				{m.respite_offer_fee({
					amount: formatMoney(EXAMPLE_CENTS),
					commission: formatMoney(exampleCommission),
					earn: formatMoney(EXAMPLE_CENTS - exampleCommission)
				})}
			</p>
		{/if}
		<div class="modal-action">
			<button type="button" class="btn btn-ghost" onclick={oncancel}>{m.common_cancel()}</button>
			<button
				type="submit"
				class="btn btn-primary"
				disabled={!canSend}
				data-testid="respite-offer-submit"
			>
				{m.respite_offer_submit()}
			</button>
		</div>
	</form>
	<button type="button" class="modal-backdrop" aria-label={m.common_close()} onclick={oncancel}
	></button>
</div>

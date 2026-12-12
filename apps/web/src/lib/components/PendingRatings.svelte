<script lang="ts">
	/** "How did it go?": the family's recent visits waiting for a rating, and
	 * the thumbs up / down dialog (Kay, 2026-12-11, like Uber Eats). Thumbs up
	 * can carry compliments shown on the helper's profile; thumbs down needs a
	 * reason only the Poppynz team sees. Hidden when nothing is waiting. */
	import { onMount } from 'svelte';
	import {
		listPendingRatings,
		rateSession,
		RATING_COMPLIMENTS,
		RATING_REASONS,
		type PendingRating,
		type RatingCompliment,
		type RatingReason
	} from '$lib/api/ratings';
	import { formatDate } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let pending = $state<Array<PendingRating>>([]);
	let rating = $state<PendingRating | null>(null);
	let thumbs = $state<'up' | 'down' | null>(null);
	let compliments = $state<Array<RatingCompliment>>([]);
	let reason = $state<RatingReason | null>(null);
	let note = $state('');
	let sending = $state(false);
	/** How long a visit stays open for rating (the server's setting). */
	let openDays = $state<number | null>(null);

	const COMPLIMENT_LABEL: Record<RatingCompliment, () => string> = {
		on_time: m.rating_compliment_on_time,
		great_with_kids: m.rating_compliment_great_with_kids,
		caring: m.rating_compliment_caring,
		tidy: m.rating_compliment_tidy,
		clear_communication: m.rating_compliment_clear_communication,
		above_and_beyond: m.rating_compliment_above_and_beyond
	};
	const REASON_LABEL: Record<RatingReason, () => string> = {
		late: m.rating_reason_late,
		no_show: m.rating_reason_no_show,
		not_as_agreed: m.rating_reason_not_as_agreed,
		communication: m.rating_reason_communication,
		safety_concern: m.rating_reason_safety_concern,
		other: m.rating_reason_other
	};

	async function load() {
		const result = await listPendingRatings();
		if (result.ok) {
			pending = result.data.pending;
			openDays = result.data.openDays;
		}
	}

	onMount(() => {
		void load();
	});

	function open(visit: PendingRating) {
		rating = visit;
		thumbs = null;
		compliments = [];
		reason = null;
		note = '';
	}

	function toggle(key: RatingCompliment) {
		compliments = compliments.includes(key)
			? compliments.filter((value) => value !== key)
			: [...compliments, key];
	}

	const canSend = $derived(
		rating !== null && thumbs !== null && (thumbs === 'up' || reason !== null) && !sending
	);

	async function send() {
		if (!rating || !thumbs || !canSend) return;
		sending = true;
		const result = await rateSession({
			sessionId: rating.sessionId,
			thumbs,
			compliments: thumbs === 'up' ? compliments : [],
			reason: thumbs === 'down' ? reason : null,
			note: note.trim() || null
		});
		sending = false;
		if (result.ok) {
			toast.success(m.ratings_thanks());
			pending = pending.filter((visit) => visit.sessionId !== rating?.sessionId);
			rating = null;
		} else {
			toast.error(
				result.error.code === 'RATING_CLOSED' && openDays !== null
					? m.ratings_closed({ days: openDays })
					: m.ratings_error()
			);
		}
	}
</script>

{#if pending.length > 0}
	<section
		class="rounded-xl border border-card-border bg-base-100 p-5"
		aria-labelledby="pending-ratings-title"
		data-testid="pending-ratings"
	>
		<h2 id="pending-ratings-title" class="font-display text-base font-bold text-base-content">
			{m.ratings_pending_title()}
		</h2>
		<p class="mt-0.5 text-sm text-base-content-muted">{m.ratings_pending_body()}</p>
		<ul class="mt-3 flex flex-col gap-2">
			{#each pending.slice(0, 5) as visit (visit.sessionId)}
				<li class="flex items-center justify-between gap-3 rounded-lg bg-base-200 px-3 py-2">
					<span class="text-sm text-base-content">
						{m.ratings_visit_with({ name: visit.helperName, date: formatDate(visit.startsAt) })}
					</span>
					<button type="button" class="btn btn-primary btn-sm" onclick={() => open(visit)}>
						{m.ratings_rate_button()}
					</button>
				</li>
			{/each}
		</ul>
	</section>
{/if}

{#if rating}
	<div class="modal modal-open" role="dialog" aria-labelledby="rate-title">
		<div class="modal-box max-w-md">
			<h3 id="rate-title" class="font-display text-lg font-bold text-base-content">
				{m.ratings_dialog_title({ name: rating.helperName })}
			</h3>
			<div class="mt-4 grid grid-cols-2 gap-3">
				<button
					type="button"
					class="btn h-auto flex-col gap-1 py-3 {thumbs === 'up' ? 'btn-primary' : 'btn-outline'}"
					aria-pressed={thumbs === 'up'}
					onclick={() => (thumbs = 'up')}
					data-testid="thumbs-up"
				>
					<span class="text-2xl" aria-hidden="true">👍</span>
					{m.ratings_thumbs_up()}
				</button>
				<button
					type="button"
					class="btn h-auto flex-col gap-1 py-3 {thumbs === 'down' ? 'btn-error' : 'btn-outline'}"
					aria-pressed={thumbs === 'down'}
					onclick={() => (thumbs = 'down')}
					data-testid="thumbs-down"
				>
					<span class="text-2xl" aria-hidden="true">👎</span>
					{m.ratings_thumbs_down()}
				</button>
			</div>

			{#if thumbs === 'up'}
				<p class="mt-4 text-sm font-semibold text-base-content">{m.ratings_compliments_label()}</p>
				<div class="mt-2 flex flex-wrap gap-2">
					{#each RATING_COMPLIMENTS as key (key)}
						<button
							type="button"
							class="badge badge-lg cursor-pointer {compliments.includes(key)
								? 'badge-primary'
								: 'badge-outline'}"
							aria-pressed={compliments.includes(key)}
							onclick={() => toggle(key)}
						>
							{COMPLIMENT_LABEL[key]()}
						</button>
					{/each}
				</div>
			{:else if thumbs === 'down'}
				<label class="mt-4 block">
					<span class="text-sm font-semibold text-base-content">{m.ratings_reason_label()}</span>
					<select class="select mt-1 w-full" bind:value={reason} data-testid="rating-reason">
						<option value={null} disabled selected>—</option>
						{#each RATING_REASONS as key (key)}
							<option value={key}>{REASON_LABEL[key]()}</option>
						{/each}
					</select>
					<span class="mt-1 block text-xs text-base-content-muted">
						<i class="las la-lock" aria-hidden="true"></i>
						{m.ratings_reason_private()}
					</span>
				</label>
			{/if}

			{#if thumbs}
				<label class="mt-4 block">
					<span class="text-sm font-semibold text-base-content">{m.ratings_note_label()}</span>
					<textarea class="textarea mt-1 w-full" rows="2" maxlength="1000" bind:value={note}
					></textarea>
				</label>
			{/if}

			<div class="modal-action">
				<button type="button" class="btn btn-ghost" onclick={() => (rating = null)}>
					{m.common_cancel()}
				</button>
				<button
					type="button"
					class="btn btn-primary"
					disabled={!canSend}
					onclick={send}
					data-testid="send-rating"
				>
					{m.ratings_submit()}
				</button>
			</div>
		</div>
		<button
			type="button"
			class="modal-backdrop"
			aria-label={m.common_close()}
			onclick={() => (rating = null)}
		></button>
	</div>
{/if}

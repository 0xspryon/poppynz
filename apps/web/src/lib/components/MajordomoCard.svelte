<script lang="ts">
	/** The helper's Majordomo card (Kay, 2026-12-11): where they stand on each
	 * rule, the hugs fast track for the tenure wait, and their title once
	 * approved (or why it's paused). */
	import { onMount } from 'svelte';
	import {
		applyMajordomo,
		fastTrackMajordomo,
		getMyMajordomo,
		type MajordomoCheckKey,
		type MyMajordomo
	} from '$lib/api/majordomo';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let data = $state<MyMajordomo | null>(null);
	let busy = $state(false);

	async function load() {
		const result = await getMyMajordomo();
		if (result.ok) data = result.data;
	}

	onMount(() => {
		void load();
	});

	const status = $derived(data?.majordomo?.status ?? null);

	function checkText(key: MajordomoCheckKey, value: MyMajordomo): string {
		const { targets, progress } = value;
		switch (key) {
			case 'approved':
				return m.majordomo_check_approved();
			case 'safety':
				return m.majordomo_check_safety();
			case 'hours':
				return m.majordomo_check_hours({ done: progress.paidHours, target: targets.paidHours });
			case 'agreements':
				return m.majordomo_check_agreements({
					done: progress.agreements,
					target: targets.agreements
				});
			case 'credential':
				return m.majordomo_check_credential();
			case 'call':
				return m.majordomo_check_call();
			case 'rating': {
				const base = m.majordomo_check_rating({
					target: targets.percentUp,
					min: targets.minRatings
				});
				return progress.ratings.percentUp === null
					? base
					: `${base} · ${m.majordomo_check_rating_now({
							percent: progress.ratings.percentUp,
							count: progress.ratings.count
						})}`;
			}
			case 'record':
				return m.majordomo_check_record({ months: Math.round(targets.cleanRecordDays / 30) });
			default:
				return m.majordomo_check_tenure({ days: targets.tenureDays });
		}
	}

	function pausedText(reason: string | null, targets: MyMajordomo['targets']) {
		switch (reason) {
			case 'rating':
				return m.majordomo_paused_rating({ percent: targets.pausePercentUp });
			case 'record':
				return m.majordomo_paused_record();
			case 'inactive':
				return m.majordomo_paused_inactive({ days: targets.inactiveDays });
			default:
				return m.majordomo_paused_safety();
		}
	}

	const tenureMissing = $derived(
		data?.progress.checks.find((check) => check.key === 'tenure')?.met === false
	);

	async function apply() {
		if (!data || busy) return;
		busy = true;
		const result = await applyMajordomo();
		busy = false;
		if (result.ok) {
			toast.success(m.majordomo_applied_toast());
			await load();
		} else toast.error(m.majordomo_apply_error());
	}

	/** Can apply: meets every rule and has no application, title or pause. */
	const canApply = $derived(
		!!data?.progress.eligible && (status === null || status === 'declined' || status === 'revoked')
	);

	/** Why the fast track can't be used yet (shown under the disabled
	 * button), or null when it can: the server's own rule. */
	const fastTrackBlocked = $derived.by(() => {
		if (!data) return null;
		switch (data.fastTrack.blockedBy) {
			case 'other_requirements':
				return m.majordomo_fast_track_blocked_requirements();
			case 'insufficient':
				return m.majordomo_fast_track_blocked_hugs({
					have: data.fastTrack.hugs,
					hugs: data.targets.fastTrackHugs
				});
			default:
				return null;
		}
	});

	async function fastTrack() {
		if (!data || busy || data.fastTrack.blockedBy !== null) return;
		busy = true;
		const result = await fastTrackMajordomo();
		busy = false;
		if (result.ok) {
			toast.success(m.majordomo_fast_track_done());
			await load();
		} else {
			toast.error(
				result.error.code === 'MAJORDOMO_FAST_TRACK_INSUFFICIENT'
					? m.majordomo_fast_track_insufficient({ hugs: data.targets.fastTrackHugs })
					: result.error.code === 'MAJORDOMO_FAST_TRACK_TOO_EARLY'
						? m.majordomo_fast_track_blocked_requirements()
						: m.majordomo_fast_track_error()
			);
			// The card may be out of date (hugs spent elsewhere, a rule changed).
			await load();
		}
	}
</script>

{#if data}
	<section
		class="rounded-xl border border-card-border bg-base-100 p-5"
		aria-labelledby="majordomo-title"
		data-testid="majordomo-card"
	>
		<div class="flex items-center gap-2">
			<i class="las la-crown text-2xl text-secondary" aria-hidden="true"></i>
			<h2 id="majordomo-title" class="font-display text-base font-bold text-base-content">
				{status === 'active'
					? m.majordomo_card_title_active()
					: status === 'paused'
						? m.majordomo_card_title_paused()
						: m.majordomo_card_title()}
			</h2>
		</div>
		{#if status === 'active'}
			<p class="mt-1 text-sm text-base-content-muted">
				{m.majordomo_card_active({ percent: data.commission.majordomoPercent })}
			</p>
		{:else if status === 'applied'}
			<p class="mt-1 text-sm font-semibold text-success" data-testid="majordomo-applied">
				{m.majordomo_applied()}
			</p>
		{:else}
			{#if status === 'paused'}
				<p class="mt-1 text-sm text-warning">
					{m.majordomo_card_paused({
						reason: pausedText(data.majordomo?.pausedReason ?? null, data.targets)
					})}
				</p>
			{:else}
				<p class="mt-1 text-sm text-base-content-muted">
					{m.majordomo_card_intro({
						percent: data.commission.majordomoPercent,
						hugs: data.targets.welcomeHugs
					})}
				</p>
			{/if}
			<ul class="mt-3 flex flex-col gap-1.5 text-sm">
				{#each data.progress.checks as check (check.key)}
					<li class="flex items-start gap-2" data-testid="majordomo-check-{check.key}">
						<i
							class="las {check.met
								? 'la-check-circle text-success'
								: 'la-circle text-outline'} mt-0.5 text-base"
							aria-hidden="true"
						></i>
						<span class={check.met ? 'text-base-content' : 'text-base-content-muted'}>
							{checkText(check.key, data)}
						</span>
					</li>
				{/each}
			</ul>
			{#if status === 'declined'}
				<p class="mt-3 text-sm text-base-content-muted">{m.majordomo_declined_note()}</p>
			{/if}
			{#if canApply}
				<p class="mt-3 text-sm font-semibold text-success">{m.majordomo_ready()}</p>
				<button
					type="button"
					class="btn btn-primary btn-sm mt-2"
					disabled={busy}
					onclick={apply}
					data-testid="majordomo-apply"
				>
					<i class="las la-crown" aria-hidden="true"></i>
					{m.majordomo_apply()}
				</button>
			{/if}
			{#if tenureMissing && !data.progress.fastTracked}
				<button
					type="button"
					class="btn btn-sm btn-secondary mt-3"
					disabled={busy || fastTrackBlocked !== null}
					aria-describedby={fastTrackBlocked ? 'majordomo-fast-track-blocked' : undefined}
					onclick={fastTrack}
					data-testid="majordomo-fast-track"
				>
					<i class="las la-heart" aria-hidden="true"></i>
					{m.majordomo_fast_track({ hugs: data.targets.fastTrackHugs })}
				</button>
				{#if fastTrackBlocked}
					<p
						id="majordomo-fast-track-blocked"
						class="mt-1 text-xs text-base-content-muted"
						data-testid="majordomo-fast-track-blocked"
					>
						{fastTrackBlocked}
					</p>
				{/if}
			{/if}
		{/if}
	</section>
{/if}

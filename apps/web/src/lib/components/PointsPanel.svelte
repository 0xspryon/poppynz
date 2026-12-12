<script lang="ts">
	/** Poppynz Points, the same screen for families and helpers: the balance,
	 * how points are earned, the rewards this role can request, open and past
	 * requests, and the points history. Errors and confirmations are toasts. */
	import { onMount } from 'svelte';
	import { getPoints, redeemPoints, type PointsReward, type PointsSummary } from '$lib/api/points';
	import { formatDate } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import {
		announceBalance,
		entryLabel,
		formatPoints,
		pointsErrorMessage,
		redemptionStatusLabel,
		rewardDescription,
		rewardLabel,
		signedPoints
	} from '$lib/points';
	import { toast } from '$lib/toast.svelte';

	interface Props {
		/** The invite screen: inviting people is how most hugs are earned. */
		inviteHref?: string;
	}

	let { inviteHref }: Props = $props();

	let data = $state<PointsSummary | null>(null);
	let loading = $state(true);
	let loadFailed = $state(false);
	/** The reward being confirmed, then requested. */
	let confirming = $state<PointsReward | null>(null);
	let redeeming = $state(false);

	async function load() {
		const result = await getPoints();
		loading = false;
		if (result.ok) {
			data = result.data;
			loadFailed = false;
			// The header badge shows the same number at once.
			announceBalance(result.data.balance);
		} else {
			loadFailed = true;
			toast.error(pointsErrorMessage(result.error));
		}
	}

	onMount(() => {
		void load();
	});

	async function redeem() {
		if (!confirming || redeeming) return;
		redeeming = true;
		const reward = confirming;
		const result = await redeemPoints(reward.key);
		redeeming = false;
		confirming = null;
		if (result.ok) {
			toast.success(m.points_redeemed({ reward: rewardLabel(reward.key) }));
		} else {
			toast.error(pointsErrorMessage(result.error));
		}
		await load();
	}

	const statusChipClass: Record<string, string> = {
		requested: 'bg-info-content text-info',
		fulfilled: 'bg-success-content text-success',
		cancelled: 'bg-base-300 text-base-content-muted'
	};
</script>

<div class="mx-auto max-w-3xl">
	<h1 class="text-2xl font-bold text-base-content lg:text-[26px]">{m.points_heading()}</h1>
	<p class="mt-1 mb-5 text-sm text-base-content-muted">{m.points_intro()}</p>

	{#if loading}
		<div class="flex justify-center py-20">
			<span class="loading loading-spinner loading-lg text-primary"></span>
		</div>
	{:else if loadFailed || !data}
		<p class="text-sm text-base-content-muted">{m.points_load_failed()}</p>
	{:else}
		<div
			class="mb-5 rounded-xl border border-card-border bg-base-100 p-5 lg:p-6"
			data-testid="points-balance"
		>
			<div class="text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
				{m.points_balance_label()}
			</div>
			<div class="mt-1 text-[34px] leading-tight font-bold text-secondary">
				{formatPoints(data.balance)}
			</div>
		</div>

		<div class="mb-5 rounded-xl border border-card-border bg-base-100 p-5 lg:p-6">
			<div class="mb-2 text-[15px] font-bold text-base-content">{m.points_how_to_earn()}</div>
			<ul class="flex flex-col gap-1.5 text-sm text-base-content-muted">
				<li>
					<i class="las la-id-card text-primary" aria-hidden="true"></i>
					{m.points_rule_profile({
						points: data.rules.profileApprovedPoints,
						fast: data.rules.profileFastPoints,
						days: data.rules.profileFastDays
					})}
				</li>
				<li>
					<i class="las la-clock text-primary" aria-hidden="true"></i>
					{m.points_rule_hours({
						points: data.rules.pointsPerPaidHour,
						days: data.rules.settleDays
					})}
				</li>
				<li>
					<i class="las la-user-plus text-primary" aria-hidden="true"></i>
					{m.points_rule_referral({
						points: data.rules.referralBonusPoints,
						hours: data.rules.referralQualifyingHours
					})}
				</li>
				<li>
					<i class="las la-user-check text-primary" aria-hidden="true"></i>
					{m.points_rule_referral_signup({
						points: data.rules.referralSignupPoints,
						limit: data.rules.referralSignupLimit
					})}
				</li>
				<li>
					<i class="las la-clipboard-list text-primary" aria-hidden="true"></i>
					{m.points_rule_waitlist({ points: data.rules.waitlistSignupPoints })}
				</li>
			</ul>
			{#if inviteHref}
				<a href={inviteHref} class="btn btn-primary btn-sm mt-4" data-testid="points-invite">
					<i class="las la-user-friends" aria-hidden="true"></i>
					{m.invite_nudge_button()}
				</a>
			{/if}
			<p class="mt-3 text-xs text-outline">{m.points_terms_note()}</p>
		</div>

		{#if data.rewards.length > 0}
			<div class="mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
				{m.points_rewards_heading()}
			</div>
			<div class="mb-5 flex flex-col gap-2">
				{#each data.rewards as reward (reward.key)}
					{@const enough = data.balance >= reward.points}
					<div
						class="flex flex-wrap items-center gap-3 rounded-[10px] border border-card-border bg-base-100 px-4 py-3.5"
						data-testid="points-reward"
					>
						<div class="min-w-48 flex-1">
							<div class="text-[14px] font-semibold text-base-content">
								{rewardLabel(reward.key)}
							</div>
							<div class="text-[12px] text-base-content-muted">{rewardDescription(reward.key)}</div>
						</div>
						<span class="text-sm font-semibold text-secondary whitespace-nowrap">
							{m.points_cost({ points: formatPoints(reward.points) })}
						</span>
						<button
							type="button"
							class="btn btn-primary btn-sm"
							disabled={!enough || redeeming}
							onclick={() => (confirming = reward)}
						>
							{enough
								? m.points_redeem()
								: m.points_need_more({ points: formatPoints(reward.points - data.balance) })}
						</button>
					</div>
				{/each}
			</div>
		{/if}

		{#if data.redemptions.length > 0}
			<div class="mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
				{m.points_requests_heading()}
			</div>
			<div class="mb-5 flex flex-col gap-2">
				{#each data.redemptions as redemption (redemption.id)}
					<div
						class="flex items-center gap-3 rounded-[10px] border border-card-border bg-base-100 px-4 py-3"
					>
						<div class="min-w-0 flex-1">
							<div class="truncate text-[13.5px] font-semibold text-base-content">
								{rewardLabel(redemption.rewardKey)}
							</div>
							<div class="text-[11.5px] text-outline">
								{m.points_requested_on({ date: formatDate(redemption.createdAt) })}
								{#if redemption.note}· {redemption.note}{/if}
							</div>
						</div>
						<span
							class="rounded-[5px] px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap
								{statusChipClass[redemption.status] ?? statusChipClass.requested}"
						>
							{redemptionStatusLabel(redemption.status)}
						</span>
					</div>
				{/each}
			</div>
		{/if}

		<div class="mb-2.5 text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.points_history_heading()}
		</div>
		{#if data.entries.length === 0}
			<p
				class="rounded-xl border border-card-border bg-base-100 p-8 text-center text-sm text-base-content-muted"
			>
				{m.points_history_empty()}
			</p>
		{:else}
			<ul class="flex flex-col gap-2" data-testid="points-history">
				{#each data.entries as entry (entry.id)}
					<li
						class="flex items-center gap-3 rounded-[10px] border border-card-border bg-base-100 px-4 py-3"
					>
						<div class="min-w-0 flex-1">
							<div class="truncate text-[13.5px] font-semibold text-base-content">
								{entryLabel(entry.kind)}
							</div>
							<div class="truncate text-[11.5px] text-outline">
								{formatDate(entry.createdAt)}
								{#if entry.note}· {entry.note}{/if}
							</div>
						</div>
						<span
							class="text-sm font-bold whitespace-nowrap {entry.points > 0
								? 'text-success'
								: 'text-base-content-muted'}"
						>
							{signedPoints(entry.points)}
						</span>
					</li>
				{/each}
			</ul>
			{#if data.entriesTruncated}
				<p class="mt-2 text-xs text-outline" data-testid="points-history-truncated">
					{m.points_history_truncated({ count: data.entries.length })}
				</p>
			{/if}
		{/if}
	{/if}
</div>

{#if confirming}
	<dialog class="modal modal-open" aria-labelledby="points-confirm-title">
		<div class="modal-box">
			<h2 id="points-confirm-title" class="text-lg font-bold text-base-content">
				{m.points_confirm_title({ reward: rewardLabel(confirming.key) })}
			</h2>
			<p class="mt-2 text-sm text-base-content-muted">
				{m.points_confirm_body({ points: formatPoints(confirming.points) })}
			</p>
			<div class="modal-action">
				<button
					type="button"
					class="btn btn-ghost"
					disabled={redeeming}
					onclick={() => (confirming = null)}
				>
					{m.common_cancel()}
				</button>
				<button
					type="button"
					class="btn btn-primary"
					disabled={redeeming}
					onclick={() => void redeem()}
				>
					{#if redeeming}<span class="loading loading-spinner loading-xs"></span>{/if}
					{m.points_redeem()}
				</button>
			</div>
		</div>
		<button
			type="button"
			class="modal-backdrop"
			aria-label={m.common_close()}
			onclick={() => (confirming = null)}
		></button>
	</dialog>
{/if}

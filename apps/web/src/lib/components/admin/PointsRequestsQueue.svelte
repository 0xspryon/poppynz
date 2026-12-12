<script lang="ts">
	/** Poppynz Points for admins (`points: manage`): reward requests to fulfil
	 * by hand (a discount on a family's next booking, a credit on a helper's
	 * next check order) or cancel (the points go back), and manual balance
	 * adjustments. Errors and confirmations are toasts. */
	import {
		adjustPoints,
		listPointsRedemptions,
		resolvePointsRedemption,
		type AdminPointsRedemption,
		type PointsRedemptionStatus
	} from '$lib/api/points';
	import { formatDateTime } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import {
		adjustmentProblem,
		formatPoints,
		pointsErrorMessage,
		redemptionStatusLabel,
		rewardLabel
	} from '$lib/points';
	import { toast } from '$lib/toast.svelte';

	let status = $state<PointsRedemptionStatus>('requested');
	let items = $state<Array<AdminPointsRedemption>>([]);
	let loading = $state(true);
	let loadFailed = $state(false);
	let busy = $state(false);
	/** The request being fulfilled or cancelled, with the admin's note. */
	let acting = $state<{ item: AdminPointsRedemption; action: 'fulfil' | 'cancel' } | null>(null);
	let note = $state('');

	let adjustEmail = $state('');
	let adjustPointsValue = $state('');
	let adjustNote = $state('');

	let seq = 0;
	async function load() {
		seq += 1;
		const mine = seq;
		const result = await listPointsRedemptions(status);
		if (mine !== seq) return;
		loading = false;
		if (result.ok) {
			items = result.data.redemptions;
			loadFailed = false;
		} else {
			loadFailed = true;
			toast.error(pointsErrorMessage(result.error));
		}
	}

	$effect(() => {
		void status;
		loading = true;
		void load();
	});

	async function submitAction() {
		if (!acting || busy) return;
		busy = true;
		const { item, action } = acting;
		const result = await resolvePointsRedemption(item.id, {
			action,
			note: note.trim() === '' ? null : note.trim()
		});
		busy = false;
		acting = null;
		note = '';
		if (result.ok) {
			toast.success(action === 'fulfil' ? m.admin_points_fulfilled() : m.admin_points_cancelled());
		} else {
			toast.error(pointsErrorMessage(result.error));
		}
		await load();
	}

	async function submitAdjustment(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		const points = Number(adjustPointsValue);
		const problem = adjustEmail.includes('@')
			? adjustmentProblem(points, adjustNote)
			: m.points_error_invalid_adjustment();
		if (problem) {
			toast.error(problem);
			return;
		}
		busy = true;
		const result = await adjustPoints({ email: adjustEmail.trim(), points, note: adjustNote.trim() });
		busy = false;
		if (result.ok) {
			toast.success(m.admin_points_adjusted({ balance: formatPoints(result.data.balance) }));
			adjustEmail = '';
			adjustPointsValue = '';
			adjustNote = '';
			await load();
		} else {
			toast.error(pointsErrorMessage(result.error));
		}
	}

	const tabs: Array<PointsRedemptionStatus> = ['requested', 'fulfilled', 'cancelled'];
</script>

<div class="mb-6">
	<h1 class="mb-1 font-display text-2xl font-bold text-base-content lg:text-3xl">
		{m.admin_points_heading()}
	</h1>
	<p class="text-sm text-base-content-muted">{m.admin_points_intro()}</p>
</div>

<div role="tablist" class="tabs-box tabs mb-4 w-fit">
	{#each tabs as tab (tab)}
		<button
			type="button"
			role="tab"
			class="tab {status === tab ? 'tab-active' : ''}"
			aria-selected={status === tab}
			onclick={() => (status = tab)}
		>
			{redemptionStatusLabel(tab)}
		</button>
	{/each}
</div>

{#if loading}
	<div class="flex justify-center py-16">
		<span class="loading loading-lg loading-spinner text-primary"></span>
	</div>
{:else if loadFailed}
	<p class="text-sm text-base-content-muted">{m.points_load_failed()}</p>
{:else if items.length === 0}
	<div class="rounded-xl border border-card-border bg-base-100 p-10 text-center">
		<p class="text-sm text-base-content-muted">{m.admin_points_empty()}</p>
	</div>
{:else}
	<ul class="flex flex-col gap-2" data-testid="points-requests">
		{#each items as item (item.id)}
			<li
				class="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-card-border bg-base-100 px-4 py-3"
				data-testid="points-request"
			>
				<div class="min-w-48 flex-1">
					<p class="font-semibold text-base-content">
						{rewardLabel(item.rewardKey)}
						<span class="font-normal text-base-content-muted">· {m.points_cost({ points: formatPoints(item.points) })}</span>
					</p>
					<p class="text-[12.5px] text-base-content">
						{item.user.name} · {item.user.email}
						{#if item.user.role}<span class="text-outline">({item.user.role})</span>{/if}
					</p>
					<p class="text-[12px] text-outline">
						{m.admin_points_requested_at({ when: formatDateTime(item.createdAt) })}
						· {m.admin_points_balance_now({ points: formatPoints(item.balance) })}
					</p>
					{#if item.note}<p class="text-[12px] text-base-content-muted">{item.note}</p>{/if}
				</div>
				{#if item.status === 'requested'}
					<div class="flex gap-2">
						<button
							type="button"
							class="btn btn-outline btn-sm"
							disabled={busy}
							onclick={() => (acting = { item, action: 'cancel' })}
						>
							{m.admin_points_cancel_refund()}
						</button>
						<button
							type="button"
							class="btn btn-sm btn-primary"
							disabled={busy}
							onclick={() => (acting = { item, action: 'fulfil' })}
						>
							{m.admin_points_mark_fulfilled()}
						</button>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<form class="mt-8 rounded-xl border border-card-border bg-base-100 p-5" onsubmit={submitAdjustment}>
	<div class="mb-1 text-[15px] font-bold text-base-content">{m.admin_points_adjust_heading()}</div>
	<p class="mb-3 text-xs text-outline">{m.admin_points_adjust_help()}</p>
	<div class="grid gap-2.5 sm:grid-cols-[2fr_1fr]">
		<label class="input w-full">
			<i class="las la-envelope text-outline" aria-hidden="true"></i>
			<input type="email" required placeholder={m.admin_points_adjust_email()} bind:value={adjustEmail} />
		</label>
		<input
			class="input w-full"
			type="number"
			step="1"
			required
			placeholder={m.admin_points_adjust_points()}
			bind:value={adjustPointsValue}
		/>
		<input
			class="input w-full sm:col-span-2"
			required
			minlength="3"
			maxlength="500"
			placeholder={m.admin_points_adjust_reason()}
			bind:value={adjustNote}
		/>
	</div>
	<button type="submit" class="btn btn-primary btn-sm mt-3" disabled={busy}>{m.admin_points_adjust_submit()}</button>
</form>

{#if acting}
	<dialog class="modal modal-open" aria-labelledby="points-action-title">
		<div class="modal-box">
			<h2 id="points-action-title" class="text-lg font-bold text-base-content">
				{acting.action === 'fulfil' ? m.admin_points_fulfil_title() : m.admin_points_cancel_title()}
			</h2>
			<p class="mt-2 text-sm text-base-content-muted">
				{acting.action === 'fulfil'
					? m.admin_points_fulfil_body({ name: acting.item.user.name, reward: rewardLabel(acting.item.rewardKey) })
					: m.admin_points_cancel_body({ points: formatPoints(acting.item.points), name: acting.item.user.name })}
			</p>
			<textarea
				class="textarea mt-3 w-full"
				rows="2"
				maxlength="500"
				placeholder={m.admin_points_note_placeholder()}
				bind:value={note}
			></textarea>
			<div class="modal-action">
				<button type="button" class="btn btn-ghost" disabled={busy} onclick={() => (acting = null)}>
					{m.common_cancel()}
				</button>
				<button type="button" class="btn btn-primary" disabled={busy} onclick={() => void submitAction()}>
					{#if busy}<span class="loading loading-spinner loading-xs"></span>{/if}
					{m.common_confirm()}
				</button>
			</div>
		</div>
		<button type="button" class="modal-backdrop" aria-label={m.common_close()} onclick={() => (acting = null)}></button>
	</dialog>
{/if}

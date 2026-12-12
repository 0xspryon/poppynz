<script lang="ts">
	/** Admin → Majordomo (Kay, 2026-12-11): helpers on the way (with what's
	 * missing), approve the ones who meet every rule, and the Majordomos with
	 * their status. Approving pays welcome hugs and makes new contracts use
	 * the Majordomo fee; revoking returns new contracts to the standard fee. */
	import { onMount } from 'svelte';
	import {
		approveMajordomo,
		declineMajordomo,
		listAdminMajordomo,
		listHelperThumbsDown,
		revokeMajordomo,
		type AdminMajordomo,
		type HelperThumbsDown,
		type MajordomoCheckKey
	} from '$lib/api/majordomo';
	import ConfirmDialog from '$lib/components/admin/ConfirmDialog.svelte';
	import { formatDate } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let data = $state<AdminMajordomo | null>(null);
	let busyId = $state<string | null>(null);
	let revoking = $state<{ userId: string; name: string } | null>(null);
	/** The helper whose thumbs down are open, with the list once loaded. */
	let reviewing = $state<{
		userId: string;
		name: string;
		items: Array<HelperThumbsDown> | null;
	} | null>(null);

	const REASON: Record<string, () => string> = {
		late: m.rating_reason_late,
		no_show: m.rating_reason_no_show,
		not_as_agreed: m.rating_reason_not_as_agreed,
		communication: m.rating_reason_communication,
		safety_concern: m.rating_reason_safety_concern,
		other: m.rating_reason_other
	};

	async function review(userId: string, name: string) {
		const opened = { userId, name, items: null };
		reviewing = opened;
		const result = await listHelperThumbsDown(userId);
		// Closed, or another helper's opened since: this answer is no longer wanted.
		if (reviewing?.userId !== opened.userId || reviewing.items !== null) return;
		if (result.ok) reviewing = { ...opened, items: result.data.thumbsDown };
		else {
			reviewing = null;
			toast.error(m.admin_majordomo_error());
		}
	}

	const SHORT: Record<MajordomoCheckKey, () => string> = {
		approved: m.majordomo_short_approved,
		safety: m.majordomo_short_safety,
		hours: m.majordomo_short_hours,
		agreements: m.majordomo_short_agreements,
		credential: m.majordomo_short_credential,
		call: m.majordomo_short_call,
		rating: m.majordomo_short_rating,
		record: m.majordomo_short_record,
		tenure: m.majordomo_short_tenure
	};
	const STATUS: Record<string, () => string> = {
		active: m.admin_majordomo_status_active,
		paused: m.admin_majordomo_status_paused,
		revoked: m.admin_majordomo_status_revoked
	};

	async function load() {
		const result = await listAdminMajordomo();
		if (result.ok) data = result.data;
		else toast.error(m.admin_majordomo_error());
	}

	onMount(() => {
		void load();
	});

	async function approve(userId: string, name: string) {
		busyId = userId;
		const result = await approveMajordomo(userId);
		busyId = null;
		if (result.ok) {
			toast.success(m.admin_majordomo_approved({ name }));
			await load();
		} else toast.error(m.admin_majordomo_error());
	}

	async function decline(userId: string) {
		busyId = userId;
		const result = await declineMajordomo(userId);
		busyId = null;
		if (result.ok) {
			toast.success(m.admin_majordomo_declined());
			await load();
		} else toast.error(m.admin_majordomo_error());
	}

	async function confirmRevoke() {
		if (!revoking) return;
		busyId = revoking.userId;
		const result = await revokeMajordomo(revoking.userId);
		busyId = null;
		revoking = null;
		if (result.ok) {
			toast.success(m.admin_majordomo_revoked());
			await load();
		} else {
			toast.error(
				result.error.code === 'MAJORDOMO_NOT_REVOCABLE'
					? m.admin_majordomo_not_revocable()
					: m.admin_majordomo_error()
			);
			await load();
		}
	}
</script>

{#snippet thumbsDownButton(userId: string, name: string)}
	<button
		type="button"
		class="btn btn-ghost btn-sm"
		onclick={() => review(userId, name)}
		data-testid="majordomo-thumbs-down"
	>
		<i class="las la-thumbs-down" aria-hidden="true"></i>
		{m.admin_majordomo_thumbs_down()}
	</button>
{/snippet}

<div class="mx-auto max-w-4xl">
	<h1 class="text-2xl font-bold text-base-content lg:text-[26px]">{m.admin_majordomo_heading()}</h1>
	{#if data}
		<p class="mt-1 mb-6 text-sm text-base-content-muted">
			{m.admin_majordomo_intro({
				hours: data.targets.paidHours,
				percent: 12,
				hugs: data.targets.welcomeHugs
			})}
		</p>

		<h2 class="mb-2 text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.admin_majordomo_applications_heading()}
		</h2>
		{#if data.applications.length === 0}
			<p
				class="mb-8 rounded-xl border border-card-border bg-base-100 p-6 text-sm text-base-content-muted"
			>
				{m.admin_majordomo_applications_empty()}
			</p>
		{:else}
			<ul class="mb-8 flex flex-col gap-2" data-testid="majordomo-applications">
				{#each data.applications as application (application.userId)}
					{@const missing = application.checks.filter((check) => !check.met)}
					<li
						class="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-base-100 p-4"
					>
						<div class="min-w-0 flex-1">
							<div class="font-semibold text-base-content">{application.name}</div>
							<div class="text-xs text-base-content-muted">
								{application.email}
								{#if application.appliedAt}
									· {m.admin_majordomo_applied_on({ date: formatDate(application.appliedAt) })}
								{/if}
							</div>
							<div class="mt-1 text-xs text-base-content-muted">
								{application.paidHours}h · {application.agreements} ·
								{application.ratings.percentUp === null
									? '—'
									: `${application.ratings.percentUp}% 👍`}
							</div>
							{#if missing.length > 0}
								<div class="mt-1 text-xs text-warning">
									{m.admin_majordomo_no_longer_eligible({
										items: missing.map((check) => SHORT[check.key]()).join(', ')
									})}
								</div>
							{/if}
						</div>
						{@render thumbsDownButton(application.userId, application.name)}
						<button
							type="button"
							class="btn btn-ghost btn-sm"
							disabled={busyId === application.userId}
							onclick={() => decline(application.userId)}
							data-testid="decline-majordomo"
						>
							{m.admin_majordomo_decline()}
						</button>
						<button
							type="button"
							class="btn btn-primary btn-sm"
							disabled={busyId === application.userId || missing.length > 0}
							onclick={() => approve(application.userId, application.name)}
							data-testid="approve-application"
						>
							{m.admin_majordomo_approve()}
						</button>
					</li>
				{/each}
			</ul>
		{/if}

		<h2 class="mb-2 text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.admin_majordomo_candidates_heading()}
		</h2>
		{#if data.candidates.length === 0}
			<p
				class="rounded-xl border border-card-border bg-base-100 p-6 text-sm text-base-content-muted"
			>
				{m.admin_majordomo_none({ hours: data.targets.paidHours })}
			</p>
		{:else}
			<ul class="flex flex-col gap-2" data-testid="majordomo-candidates">
				{#each data.candidates as candidate (candidate.userId)}
					{@const missing = candidate.checks.filter((check) => !check.met)}
					<li
						class="flex flex-wrap items-center gap-3 rounded-xl border border-card-border bg-base-100 p-4"
					>
						<div class="min-w-0 flex-1">
							<div class="font-semibold text-base-content">{candidate.name}</div>
							<div class="text-xs text-base-content-muted">{candidate.email}</div>
							<div class="mt-1 text-xs text-base-content-muted">
								{candidate.paidHours}h · {candidate.agreements} ·
								{candidate.ratings.percentUp === null ? '—' : `${candidate.ratings.percentUp}% 👍`}
							</div>
						</div>
						{@render thumbsDownButton(candidate.userId, candidate.name)}
						{#if candidate.eligible}
							<span class="badge badge-success">{m.admin_majordomo_ready()}</span>
							<button
								type="button"
								class="btn btn-primary btn-sm"
								disabled={busyId === candidate.userId}
								onclick={() => approve(candidate.userId, candidate.name)}
								data-testid="approve-majordomo"
							>
								{m.admin_majordomo_approve()}
							</button>
						{:else}
							<span class="text-xs text-base-content-muted">
								{m.admin_majordomo_missing({
									items: missing.map((check) => SHORT[check.key]()).join(', ')
								})}
							</span>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}

		<h2 class="mt-8 mb-2 text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.admin_majordomo_list_heading()}
		</h2>
		{#if data.majordomos.length === 0}
			<p
				class="rounded-xl border border-card-border bg-base-100 p-6 text-sm text-base-content-muted"
			>
				{m.admin_majordomo_list_empty()}
			</p>
		{:else}
			<ul class="flex flex-col gap-2" data-testid="majordomo-list">
				{#each data.majordomos as row (row.userId)}
					<li
						class="flex flex-wrap items-center gap-3 rounded-xl border border-card-border bg-base-100 p-4"
					>
						<div class="min-w-0 flex-1">
							<div class="font-semibold text-base-content">{row.name}</div>
							<div class="text-xs text-base-content-muted">
								{row.email}{#if row.approvedAt}
									· {formatDate(row.approvedAt)}{/if}
							</div>
						</div>
						<span class="badge {row.status === 'active' ? 'badge-success' : 'badge-ghost'}">
							{STATUS[row.status]?.() ?? row.status}
						</span>
						{@render thumbsDownButton(row.userId, row.name)}
						{#if row.status !== 'revoked'}
							<button
								type="button"
								class="btn btn-ghost btn-sm"
								disabled={busyId === row.userId}
								onclick={() => (revoking = { userId: row.userId, name: row.name })}
							>
								{m.admin_majordomo_revoke()}
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>

<ConfirmDialog
	open={revoking !== null}
	title={m.admin_majordomo_revoke_title({ name: revoking?.name ?? '' })}
	body={m.admin_majordomo_revoke_body()}
	confirmLabel={m.admin_majordomo_revoke()}
	busy={busyId !== null}
	onconfirm={confirmRevoke}
	oncancel={() => (revoking = null)}
/>

{#if reviewing}
	<div
		class="modal modal-open"
		role="dialog"
		aria-modal="true"
		aria-label={m.admin_majordomo_thumbs_down_title({ name: reviewing.name })}
		tabindex="-1"
		onkeydown={(event) => {
			if (event.key === 'Escape') reviewing = null;
		}}
		data-testid="majordomo-thumbs-down-dialog"
	>
		<div
			class="modal-box max-w-lg border border-card-border"
			tabindex="-1"
			{@attach (box) => box.focus()}
		>
			<h3 class="font-display text-xl font-bold text-base-content">
				{m.admin_majordomo_thumbs_down_title({ name: reviewing.name })}
			</h3>
			<p class="py-2 text-sm text-base-content-muted">{m.admin_majordomo_thumbs_down_intro()}</p>
			{#if reviewing.items === null}
				<span class="loading loading-spinner loading-sm"></span>
			{:else if reviewing.items.length === 0}
				<p class="text-sm text-base-content-muted">{m.admin_majordomo_thumbs_down_empty()}</p>
			{:else}
				<ul class="flex flex-col gap-2">
					{#each reviewing.items as item (item.ratingId)}
						<li class="rounded-lg border border-card-border p-3 text-sm">
							<div class="font-semibold text-base-content">
								{item.reason ? (REASON[item.reason]?.() ?? item.reason) : '—'}
							</div>
							{#if item.note}
								<p class="mt-1 whitespace-pre-line text-base-content">{item.note}</p>
							{/if}
							<div class="mt-1 text-xs text-base-content-muted">
								{m.admin_majordomo_thumbs_down_from({
									family: item.familyName,
									date: formatDate(item.sessionStartsAt)
								})}
							</div>
							{#if !item.counted}
								<div class="mt-1 text-xs text-warning">
									{m.admin_majordomo_thumbs_down_not_counted()}
								</div>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<div class="modal-action">
				<button type="button" class="btn btn-ghost" onclick={() => (reviewing = null)}>
					{m.common_close()}
				</button>
			</div>
		</div>
		<button
			type="button"
			class="modal-backdrop"
			onclick={() => (reviewing = null)}
			aria-label={m.common_close()}
		></button>
	</div>
{/if}

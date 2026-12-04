<script lang="ts">
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import {
		describeApprovalBlocker,
		listApprovalRequests,
		type ApprovalQueue,
		type ApprovalQueueEntry
	} from '$lib/api/admin-approvals';
	import BookingLinkCard from '$lib/components/admin/BookingLinkCard.svelte';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import { m } from '$lib/paraglide/messages';
	type Filter = 'needs-action' | 'all' | 'approved' | 'rejected';
	type RoleFilter = 'all' | 'family' | 'service-provider';

	let queue = $state<ApprovalQueue | null>(null);
	let loading = $state(true);
	let errorMessage = $state('');
	let filter = $state<Filter>('needs-action');
	let roleFilter = $state<RoleFilter>('all');
	let search = $state('');

	type VouchFilter = 'all' | 'needs-chat' | 'vouched' | 'concerns';
	let vouchFilter = $state<VouchFilter>('all');

	const isHelper = (entry: ApprovalQueueEntry) => entry.applicant.role === 'service-provider';
	const needsChat = (entry: ApprovalQueueEntry) =>
		isHelper(entry) && entry.vouches.counting < 2 && !entry.hasGeneralRemarks;
	const matchesVouchFilter = (entry: ApprovalQueueEntry, key: VouchFilter) =>
		key === 'all' ||
		(key === 'needs-chat' && needsChat(entry)) ||
		(key === 'vouched' && isHelper(entry) && entry.vouches.counting >= 2) ||
		(key === 'concerns' && isHelper(entry) && entry.vouches.hasConcern);

	$effect(() => {
		if (roleFilter === 'family') vouchFilter = 'all';
	});

	const roleLabel = (role: ApprovalQueueEntry['applicant']['role']) =>
		role === 'family' ? m.admin_requests_role_family() : m.admin_requests_role_helper();

	async function load() {
		errorMessage = '';
		const result = await listApprovalRequests();
		if (result.ok) {
			queue = result.data;
		} else {
			errorMessage =
				result.error.code === 'FORBIDDEN' || result.error.code === 'UNAUTHORIZED'
					? m.admin_requests_error_forbidden()
					: m.common_error_generic();
		}
		loading = false;
	}

	onMount(() => {
		void load();
	});

	function applicantName(entry: ApprovalQueueEntry): string {
		const name = [entry.applicant.firstName, entry.applicant.lastName].filter(Boolean).join(' ');
		return name || entry.applicant.email;
	}

	function initials(entry: ApprovalQueueEntry): string {
		const first = entry.applicant.firstName?.charAt(0) ?? '';
		const last = entry.applicant.lastName?.charAt(0) ?? '';
		return (first + last).toUpperCase() || entry.applicant.email.charAt(0).toUpperCase();
	}

	function warningsText(entry: ApprovalQueueEntry): string | null {
		const missing = entry.warnings.missingRequiredDocuments;
		const parts: Array<string> = [];
		if (missing.length === 1) parts.push(m.admin_requests_warning_doc_missing({ name: missing[0].name }));
		else if (missing.length > 1)
			parts.push(m.admin_requests_warning_docs_missing({ count: missing.length }));
		if (entry.warnings.missingServicesOffered) parts.push(m.admin_requests_warning_no_services());
		return parts.length > 0 ? parts.join(' · ') : null;
	}

	function waitingText(entry: ApprovalQueueEntry): string {
		if (entry.status !== 'submitted') return '—';
		const ms = Date.now() - new Date(entry.createdAt).getTime();
		const hours = Math.floor(ms / (60 * 60 * 1000));
		if (hours < 1) return m.admin_requests_waiting_under_hour();
		if (hours < 24) return m.admin_requests_waiting_hours({ count: hours });
		const days = Math.floor(hours / 24);
		return m.admin_requests_waiting_days({ count: days });
	}

	const filtered = $derived.by(() => {
		if (!queue) return [];
		const query = search.trim().toLowerCase();
		return queue.requests.filter((entry) => {
			if (filter === 'needs-action' && entry.status !== 'submitted') return false;
			if (filter === 'approved' && entry.status !== 'approved') return false;
			if (filter === 'rejected' && entry.status !== 'rejected') return false;
			if (roleFilter !== 'all' && entry.applicant.role !== roleFilter) return false;
			if (!matchesVouchFilter(entry, vouchFilter)) return false;
			if (query) {
				const haystack = `${applicantName(entry)} ${entry.applicant.email}`.toLowerCase();
				if (!haystack.includes(query)) return false;
			}
			return true;
		});
	});

	const filters = $derived.by((): Array<{ key: Filter; label: string }> => {
		const counts = queue?.counts;
		const withCount = (label: string, count: number | undefined) =>
			count === undefined ? label : m.admin_requests_filter_count({ label, count });
		return [
			{
				key: 'needs-action',
				label: withCount(m.admin_requests_filter_needs_action(), counts?.submitted)
			},
			{ key: 'all', label: withCount(m.admin_requests_filter_all(), counts?.total) },
			{ key: 'approved', label: withCount(m.admin_requests_filter_approved(), counts?.approved) },
			{ key: 'rejected', label: withCount(m.admin_requests_filter_rejected(), counts?.rejected) }
		];
	});

	const roleFilters: Array<{ key: RoleFilter; label: string }> = [
		{ key: 'all', label: m.admin_requests_role_filter_everyone() },
		{ key: 'family', label: m.admin_requests_role_filter_families() },
		{ key: 'service-provider', label: m.admin_requests_role_filter_helpers() }
	];

	const vouchFilters = $derived.by((): Array<{ key: VouchFilter; label: string }> => {
		const pool = (queue?.requests ?? []).filter(
			(entry) =>
				(filter !== 'needs-action' || entry.status === 'submitted') &&
				(filter !== 'approved' || entry.status === 'approved') &&
				(filter !== 'rejected' || entry.status === 'rejected')
		);
		const count = (key: VouchFilter) => pool.filter((entry) => matchesVouchFilter(entry, key)).length;
		return [
			{ key: 'all', label: m.admin_requests_vouch_filter_all() },
			{
				key: 'needs-chat',
				label: m.admin_requests_filter_count({
					label: m.admin_requests_vouch_filter_needs_chat(),
					count: count('needs-chat')
				})
			},
			{
				key: 'vouched',
				label: m.admin_requests_filter_count({
					label: m.admin_requests_vouch_filter_vouched(),
					count: count('vouched')
				})
			},
			{
				key: 'concerns',
				label: m.admin_requests_filter_count({
					label: m.admin_requests_vouch_filter_concerns(),
					count: count('concerns')
				})
			}
		];
	});
</script>

<svelte:head>
	<title>{m.admin_requests_page_title()}</title>
</svelte:head>

<div class="mx-auto max-w-5xl">
	<div class="flex flex-wrap items-start justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold text-base-content lg:text-[26px]">{m.admin_requests_heading()}</h1>
			<p class="mt-1 text-sm text-base-content-muted">
				{m.admin_requests_subheading()}
			</p>
		</div>
		<label class="input w-full sm:w-60">
			<i class="las la-search text-base text-outline" aria-hidden="true"></i>
			<input type="search" placeholder={m.admin_requests_search_placeholder()} bind:value={search} />
		</label>
	</div>

	<div class="mt-4">
		<BookingLinkCard />
	</div>

	<div class="mt-4 mb-4 flex flex-wrap items-center gap-1.5">
		{#each filters as entry (entry.key)}
			<button
				type="button"
				class="rounded-pill px-4 py-2 text-[12.5px]
					{filter === entry.key
					? 'bg-secondary font-semibold text-secondary-content'
					: 'border border-outline-variant bg-base-100 font-medium text-base-content-muted'}"
				onclick={() => (filter = entry.key)}
			>
				{entry.label}
			</button>
		{/each}
		<span class="mx-1 hidden h-5 w-px bg-outline-variant sm:block" aria-hidden="true"></span>
		{#each roleFilters as entry (entry.key)}
			<button
				type="button"
				class="rounded-pill px-3.5 py-2 text-[12.5px]
					{roleFilter === entry.key
					? 'bg-primary font-semibold text-primary-content'
					: 'border border-outline-variant bg-base-100 font-medium text-base-content-muted'}"
				onclick={() => (roleFilter = entry.key)}
			>
				{entry.label}
			</button>
		{/each}
	</div>

	{#if roleFilter !== 'family'}
		<div class="mb-4 -mt-2 flex flex-wrap items-center gap-1.5">
			<span class="mr-1 text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase"
				>{m.admin_requests_vouch_filter_label()}</span
			>
			{#each vouchFilters as entry (entry.key)}
				<button
					type="button"
					class="rounded-pill px-4 py-2 text-[12.5px]
						{vouchFilter === entry.key
						? 'bg-secondary font-semibold text-secondary-content'
						: 'border border-outline-variant bg-base-100 font-medium text-base-content-muted'}"
					onclick={() => (vouchFilter = entry.key)}
				>
					{entry.label}
				</button>
			{/each}
		</div>
	{/if}

	{#if loading}
		<div class="flex justify-center py-24">
			<span class="loading loading-spinner loading-lg text-primary"></span>
		</div>
	{:else if errorMessage}
		<p role="alert" class="text-sm font-medium text-error">{errorMessage}</p>
	{:else if filtered.length === 0}
		<p
			class="rounded-xl border border-card-border bg-base-100 p-8 text-center text-sm text-base-content-muted"
		>
			{search.trim() || filter !== 'all' || roleFilter !== 'all'
				? m.admin_requests_empty_filtered()
				: m.admin_requests_empty()}
		</p>
	{:else}
		<div
			class="hidden grid-cols-[minmax(200px,260px)_130px_1fr_110px_100px] gap-3.5 px-4 pb-2
				text-[10.5px] font-semibold tracking-[0.08em] text-outline uppercase lg:grid"
		>
			<span>{m.admin_requests_col_applicant()}</span>
			<span>{m.admin_requests_col_status()}</span>
			<span>{m.admin_requests_col_warnings()}</span>
			<span>{m.admin_requests_col_waiting()}</span>
			<span class="text-right">{m.admin_requests_col_action()}</span>
		</div>
		<div class="flex flex-col gap-2">
			{#each filtered as entry (entry.id)}
				{@const warnings = warningsText(entry)}
				<div
					class="rounded-[10px] border border-card-border bg-base-100 p-4
						lg:grid lg:grid-cols-[minmax(200px,260px)_130px_1fr_110px_100px] lg:items-center
						lg:gap-3.5"
				>
					<div class="flex min-w-0 items-center gap-2.5">
						<span
							class="flex size-8.5 shrink-0 items-center justify-center rounded-full bg-base-400
								text-[13px] font-bold text-secondary"
						>
							{initials(entry)}
						</span>
						<div class="min-w-0">
							<div class="truncate text-[13.5px] font-semibold text-base-content">
								{applicantName(entry)}
							</div>
							<div class="truncate text-[11.5px] text-outline">
								<span class="font-medium text-base-content-muted"
									>{roleLabel(entry.applicant.role)}</span
								>
								· {entry.applicant.email}
							</div>
							{#if isHelper(entry)}
								<div class="mt-1 flex flex-wrap items-center gap-1.5">
									<span
										class="rounded-[5px] px-2 py-0.5 text-[11px] font-semibold
											{entry.vouches.counting >= 2
											? 'bg-success-content text-success'
											: 'bg-base-300 text-base-content-muted'}"
									>
										{m.admin_requests_vouches_badge({ count: entry.vouches.counting })}
									</span>
									{#if entry.vouches.hasConcern}
										<span
											class="rounded-[5px] bg-error-content px-2 py-0.5 text-[11px] font-semibold text-error"
										>
											{m.admin_requests_concern_badge()}
										</span>
									{/if}
								</div>
							{/if}
						</div>
					</div>
					<div class="mt-2 lg:mt-0">
						<StatusChip status={entry.status} />
					</div>
					<div class="mt-2 text-xs lg:mt-0 lg:text-[12.5px]">
						{#if entry.status === 'submitted' && entry.approvalBlockers.length > 0}
							<!-- Flagged, not approvable (UAT #25): says what blocks it. -->
							<span class="flex items-center gap-1 font-semibold text-error">
								<i class="las la-ban" aria-hidden="true"></i>
								{entry.approvalBlockers.length === 1
									? m.admin_requests_cant_approve_one({
											reason: describeApprovalBlocker(entry.approvalBlockers[0]).toLowerCase()
										})
									: m.admin_requests_cant_approve_many({ count: entry.approvalBlockers.length })}
							</span>
						{:else if warnings}
							<span class="text-warning">{warnings}</span>
						{:else}
							<span class="text-base-content-muted">{m.admin_requests_no_warnings()}</span>
						{/if}
					</div>
					<div class="mt-1 text-xs text-base-content-muted lg:mt-0 lg:text-[12.5px]">
						{waitingText(entry)}
					</div>
					<div class="mt-3 lg:mt-0 lg:text-right">
						<a
							href={resolve('/admin/approval-requests/[id]', { id: entry.id })}
							class="btn btn-sm {entry.status === 'submitted' ? 'btn-primary' : 'btn-outline'}"
						>
							{entry.status === 'submitted' ? m.admin_requests_review() : m.common_view()}
						</a>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

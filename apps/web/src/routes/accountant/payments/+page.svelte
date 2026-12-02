<script lang="ts">
	/** Every payment in a period (UAT): who paid, when and for what — a
	 * Credibled background check or a booking — so "John paid for his check
	 * on the 3rd and for a booking on the 10th" is one filter away, without
	 * going through the reconciliation. On screen and as CSV. */
	import { onMount } from 'svelte';
	import {
		accountantErrorText,
		listPayments,
		paymentKindLabel,
		paymentsCsvUrl,
		paymentStatusLabel,
		type PaymentFilter,
		type PaymentList,
		type PaymentRow
	} from '$lib/api/accountant';
	import StatusChip from '$lib/components/StatusChip.svelte';
	import { formatDate, formatDateTimeIn, formatDateWithWeekday } from '$lib/date';
	import { formatMoney } from '$lib/money';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	type KindFilter = '' | 'credibled_order' | 'bookings';
	type StatusFilter = '' | 'paid' | 'refunded' | 'failed';

	const pad = (value: number) => String(value).padStart(2, '0');
	const now = new Date();
	const startOfMonth = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
	const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

	let from = $state(startOfMonth);
	let to = $state(today);
	let kind = $state<KindFilter>('');
	let status = $state<StatusFilter>('paid');
	let party = $state('');
	let result = $state.raw<PaymentList | null>(null);
	let loading = $state(false);
	let loadFailed = $state(false);

	const filter = $derived<PaymentFilter>({
		from,
		to,
		kind: kind === 'bookings' ? 'contract_cycle,contract_extra_session' : kind || undefined,
		status:
			status === 'paid'
				? 'captured,authorised'
				: status === 'refunded'
					? 'refunded'
					: status === 'failed'
						? 'failed'
						: undefined,
		party: party.trim() || undefined
	});
	const csvHref = $derived(paymentsCsvUrl(filter));

	async function load(event?: SubmitEvent) {
		event?.preventDefault();
		if (loading) return;
		loading = true;
		const response = await listPayments(filter);
		loading = false;
		if (response.ok) {
			result = response.data;
			loadFailed = false;
		} else {
			loadFailed = result === null;
			toast.error(accountantErrorText(response.error), {
				title: m.books_payments_not_loaded_title()
			});
		}
	}

	onMount(() => {
		void load();
	});

	const tone = (row: PaymentRow) =>
		row.released
			? ('empty' as const)
			: row.status === 'captured' || row.status === 'authorised'
				? ('approved' as const)
				: row.status === 'failed'
					? ('rejected' as const)
					: row.status === 'refunded'
						? ('proposed' as const)
						: ('in-progress' as const);

	/** What the payment was for, beyond its type. */
	const detail = (row: PaymentRow) => {
		if (row.kind === 'credibled_order') return m.books_payment_detail_check();
		if (row.extraSessionDate) {
			return m.books_payment_detail_extra({ date: formatDateWithWeekday(row.extraSessionDate) });
		}
		if (row.cycleNumber !== null) {
			return m.books_payment_detail_cycle({ cycle: String(row.cycleNumber) });
		}
		return '';
	};
</script>

<svelte:head>
	<title>{m.books_payments_page_title()}</title>
</svelte:head>

<div class="mb-6">
	<h1 class="mb-1 font-display text-2xl font-bold text-base-content lg:text-3xl">
		{m.books_payments_heading()}
	</h1>
	<p class="text-sm text-base-content-muted">{m.books_payments_intro()}</p>
</div>

<form class="mb-5 flex flex-wrap items-end gap-3" onsubmit={load}>
	<label class="flex flex-col gap-1">
		<span class="text-sm font-medium">{m.books_filter_from()}</span>
		<input type="date" class="input-bordered input input-sm" bind:value={from} required />
	</label>
	<label class="flex flex-col gap-1">
		<span class="text-sm font-medium">{m.books_filter_to()}</span>
		<input type="date" class="input-bordered input input-sm" bind:value={to} required />
	</label>
	<label class="flex flex-col gap-1">
		<span class="text-sm font-medium">{m.books_payments_filter_kind()}</span>
		<select class="select-bordered select select-sm" bind:value={kind} data-testid="payment-kind">
			<option value="">{m.books_payments_kind_all()}</option>
			<option value="credibled_order">{m.books_payment_kind_credibled()}</option>
			<option value="bookings">{m.books_payments_kind_bookings()}</option>
		</select>
	</label>
	<label class="flex flex-col gap-1">
		<span class="text-sm font-medium">{m.books_col_status()}</span>
		<select class="select-bordered select select-sm" bind:value={status}>
			<option value="">{m.books_payments_status_all()}</option>
			<option value="paid">{m.books_payment_status_paid()}</option>
			<option value="refunded">{m.books_payment_status_refunded()}</option>
			<option value="failed">{m.books_payment_status_failed()}</option>
		</select>
	</label>
	<label class="flex min-w-48 flex-1 flex-col gap-1">
		<span class="text-sm font-medium">{m.books_payments_filter_party()}</span>
		<input
			type="search"
			class="input-bordered input input-sm"
			placeholder={m.books_payments_filter_party_placeholder()}
			maxlength="200"
			bind:value={party}
		/>
	</label>
	<button type="submit" class="btn btn-sm btn-primary" disabled={loading}>
		{#if loading}<span class="loading loading-xs loading-spinner"></span>{/if}
		{m.books_payments_show()}
	</button>
	<a class="btn btn-outline btn-sm" href={csvHref} download rel="external">
		<i class="las la-file-csv" aria-hidden="true"></i>
		{m.books_export_csv()}
	</a>
</form>

{#if result}
	<div class="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3" data-testid="payment-totals">
		<div class="rounded-xl border border-card-border bg-base-100 px-4 py-3">
			<p class="text-xs text-base-content-muted">{m.books_payments_total_collected()}</p>
			<p class="text-lg font-semibold tabular-nums">
				{formatMoney(result.totals.collectedCents)}
			</p>
			<p class="text-xs text-base-content-muted">
				{m.books_totals_count({ count: String(result.totals.count) })}
			</p>
		</div>
		<div class="rounded-xl border border-card-border bg-base-100 px-4 py-3">
			<p class="text-xs text-base-content-muted">{m.books_payment_kind_credibled()}</p>
			<p class="text-lg font-semibold tabular-nums">
				{formatMoney(result.totals.backgroundChecksCents)}
			</p>
		</div>
		<div class="rounded-xl border border-card-border bg-base-100 px-4 py-3">
			<p class="text-xs text-base-content-muted">{m.books_payments_kind_bookings()}</p>
			<p class="text-lg font-semibold tabular-nums">{formatMoney(result.totals.bookingsCents)}</p>
			{#if result.totals.refundedCents > 0}
				<p class="text-xs text-base-content-muted">
					{m.books_payments_refunded_of({ amount: formatMoney(result.totals.refundedCents) })}
				</p>
			{/if}
		</div>
	</div>
{/if}

{#if loading && !result}
	<div class="flex justify-center py-16">
		<span class="loading loading-lg loading-spinner text-primary"></span>
	</div>
{:else if loadFailed}
	<p class="text-sm text-base-content-muted">{m.books_load_failed()}</p>
{:else if result && result.items.length === 0}
	<div class="rounded-xl border border-card-border bg-base-100 p-10 text-center">
		<p class="text-sm text-base-content-muted">{m.books_payments_empty()}</p>
	</div>
{:else if result}
	<div class="overflow-x-auto rounded-xl border border-card-border bg-base-100">
		<table class="table table-sm" data-testid="payment-table">
			<thead>
				<tr>
					<th>{m.books_col_date()}</th>
					<th>{m.books_payments_col_payer()}</th>
					<th>{m.books_col_type()}</th>
					<th>{m.books_col_status()}</th>
					<th class="text-right">{m.books_payments_col_total()}</th>
					<th class="hidden text-right md:table-cell">{m.books_payments_col_tax()}</th>
					<th class="hidden lg:table-cell">{m.books_payments_col_helper()}</th>
					<th class="hidden xl:table-cell">{m.books_col_reference()}</th>
				</tr>
			</thead>
			<tbody>
				{#each result.items as row (row.id)}
					<tr data-testid="payment-row">
						<td
							class="whitespace-nowrap"
							title={formatDateTimeIn(row.paidAt ?? row.createdAt, 'America/Toronto')}
						>
							{formatDate(row.paidAt ?? row.createdAt)}
						</td>
						<td class="min-w-40">
							<span class="block font-medium text-base-content">{row.payer?.name || '—'}</span>
							<span class="block text-xs text-base-content-muted">{row.payer?.email ?? ''}</span>
						</td>
						<td class="min-w-40">
							<span class="block">{paymentKindLabel(row.kind)}</span>
							<span class="block text-xs text-base-content-muted">{detail(row)}</span>
						</td>
						<td>
							<StatusChip status={tone(row)} label={paymentStatusLabel(row)} />
							{#if row.refundedAt}
								<span class="mt-0.5 block text-xs text-base-content-muted">
									{m.books_payments_refunded_on({ date: formatDate(row.refundedAt) })}
								</span>
							{/if}
						</td>
						<td class="text-right tabular-nums">
							{formatMoney(row.collectedCents > 0 ? row.collectedCents : row.totalCents)}
						</td>
						<td class="hidden text-right tabular-nums md:table-cell">
							{formatMoney(row.taxCents)}
						</td>
						<td class="hidden lg:table-cell"
							>{row.counterpart?.name || row.counterpart?.email || '—'}</td
						>
						<td class="hidden font-mono text-xs xl:table-cell">
							{row.providerReference ?? '—'}
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
{/if}

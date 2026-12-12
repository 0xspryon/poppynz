<script lang="ts">
	/** The paid respite receipt: every visit, the booking fee, the tax and any
	 * refund, with a PDF to download and a way to ask for a funder's signed
	 * worker form. A cancellation charge is never shown as hours of care. */
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		downloadCareReceipt,
		getCareReceipt,
		requestWorkerForm,
		type CareReceiptData
	} from '$lib/api/care-receipts';
	import { formatSessionRange } from '$lib/contract-sessions';
	import { formatDate, formatDateWithWeekday } from '$lib/date';
	import { formatNumber, intlLocale } from '$lib/locale';
	import { m } from '$lib/paraglide/messages';
	import { refundStatusChip } from '$lib/session-money';
	import { localizeTaxLabel } from '$lib/tax-label';
	import { toast } from '$lib/toast.svelte';

	const id = $derived(page.params.id ?? '');
	let data = $state<CareReceiptData | null>(null);
	// A receipt that does not exist reads differently from one we could not
	// load just now (network, server): the second is worth trying again.
	let failure = $state<'not_found' | 'error' | null>(null);
	let childName = $state('');
	let downloading = $state(false);
	let program = $state('');
	let requesting = $state(false);
	let requested = $state(false);

	$effect(() => {
		const paymentId = id;
		data = null;
		failure = null;
		void getCareReceipt(paymentId).then((result) => {
			if (paymentId !== id) return;
			if (result.ok) data = result.data;
			else
				failure =
					result.error.code === 'CARE_RECEIPT_NOT_FOUND' ||
					result.error.code === 'INVALID_CARE_RECEIPT_INPUT'
						? 'not_found'
						: 'error';
		});
	});

	const receipt = $derived(data?.state === 'ready' ? data.receipt : null);
	const money = (cents: number) =>
		new Intl.NumberFormat(intlLocale(), {
			style: 'currency',
			currency: receipt?.currency ?? 'CAD'
		}).format(cents / 100);
	const hours = (minutes: number) => formatNumber(minutes / 60, { maximumFractionDigits: 2 });

	async function download() {
		if (!receipt || downloading) return;
		downloading = true;
		const blob = await downloadCareReceipt(id, {
			locale: intlLocale().startsWith('fr') ? 'fr' : 'en',
			childName: childName.trim() || null
		});
		downloading = false;
		if (!blob) {
			toast.error(m.care_receipt_download_error());
			return;
		}
		const url = URL.createObjectURL(blob);
		const link = document.createElement('a');
		link.href = url;
		link.download = `Poppynz-${receipt.number}.pdf`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 10_000);
	}

	async function requestForm(event: SubmitEvent) {
		event.preventDefault();
		if (requesting || program.trim() === '') return;
		requesting = true;
		const result = await requestWorkerForm(id, program.trim());
		requesting = false;
		if (result.ok) {
			requested = true;
			toast.success(m.care_receipt_form_sent());
		} else if (result.error.code === 'WORKER_FORM_LIMIT_REACHED') {
			// Already asked a few times: our team has it.
			requested = true;
			toast.info(m.care_receipt_form_limit());
		} else toast.error(m.care_receipt_form_error());
	}
</script>

<svelte:head><title>{m.care_receipt_page_title()}</title></svelte:head>

<div class="mx-auto flex max-w-2xl flex-col gap-4">
	<a
		href={resolve('/family/billing')}
		class="inline-flex items-center gap-1.5 text-sm font-semibold text-primary"
	>
		<i class="las la-angle-left" aria-hidden="true"></i>
		{m.refunds_receipt_back()}
	</a>
	{#if failure}
		<p role="alert" class="text-sm font-medium text-error" data-testid="care-receipt-{failure}">
			{failure === 'not_found' ? m.care_receipt_not_found() : m.refunds_receipt_load_error()}
		</p>
	{:else if data === null}
		<div class="flex justify-center py-24">
			<span class="loading loading-lg loading-spinner text-primary"></span>
		</div>
	{:else if data.state === 'pending'}
		<p
			class="rounded-xl border border-card-border bg-base-100 p-6 text-sm text-base-content"
			data-testid="care-receipt-pending"
		>
			{data.reason === 'under_review' ? m.care_receipt_pending_review() : m.care_receipt_pending()}
		</p>
	{:else if receipt}
		<article
			class="rounded-xl border border-card-border bg-base-100 p-6 lg:p-8"
			data-testid="care-receipt"
		>
			<h1 class="font-display text-xl font-bold text-base-content">{m.care_receipt_title()}</h1>
			<dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
				<dt class="text-base-content-muted">{m.care_receipt_number()}</dt>
				<dd>{receipt.number}</dd>
				<dt class="text-base-content-muted">{m.care_receipt_paid()}</dt>
				<dd>{formatDate(receipt.paidOn)}</dd>
				<dt class="text-base-content-muted">{m.care_receipt_payer()}</dt>
				<dd>{receipt.payerName}</dd>
				<dt class="text-base-content-muted">{m.care_receipt_helper()}</dt>
				<dd>{receipt.helperName}</dd>
			</dl>

			<ul class="mt-5 flex flex-col gap-3 border-t border-base-300 pt-4 text-sm">
				{#each receipt.lines as line, index (`${line.sessionId}-${index}`)}
					<li class="flex justify-between gap-4" data-testid="care-receipt-{line.kind}">
						<div>
							<div class="font-semibold text-base-content">{line.serviceName}</div>
							<div class="text-xs text-base-content-muted">
								{formatDateWithWeekday(line.date)}
								{#if line.kind === 'visit'}
									· {formatSessionRange({
										weekday: 0,
										startMinutes: line.startMinutes,
										endMinutes: line.endMinutes
									})}
									· {m.care_receipt_hours_rate({
										hours: hours(line.minutes ?? 0),
										rate: money(line.rateCents ?? 0)
									})}
								{:else}
									· {m.care_receipt_cancellation()}
								{/if}
							</div>
						</div>
						<div class="shrink-0 tabular-nums">{money(line.careCents)}</div>
					</li>
				{/each}
			</ul>

			<dl class="mt-4 flex flex-col gap-1.5 border-t border-base-300 pt-4 text-[13px]">
				<div class="flex justify-between">
					<dt class="text-base-content-muted">{m.care_receipt_services()}</dt>
					<dd class="tabular-nums">{money(receipt.careCents)}</dd>
				</div>
				<div class="flex justify-between">
					<dt class="text-base-content-muted">{m.care_receipt_fee()}</dt>
					<dd class="tabular-nums">{money(receipt.feeCents)}</dd>
				</div>
				{#each receipt.taxLines as line (`${line.label}-${line.registrationNumber}`)}
					<div class="flex justify-between">
						<dt class="text-base-content-muted">
							{localizeTaxLabel(line.label)}
							{#if line.registrationNumber}({line.registrationNumber}){/if}
						</dt>
						<dd class="tabular-nums">{money(line.taxCents)}</dd>
					</div>
				{/each}
				{#if receipt.carriedInCents > 0}
					<div class="flex justify-between">
						<dt class="text-base-content-muted">{m.care_receipt_carried()}</dt>
						<dd class="tabular-nums">{money(receipt.carriedInCents)}</dd>
					</div>
				{/if}
				<div class="flex justify-between border-t border-base-300 pt-1.5 text-sm font-bold">
					<dt>{m.care_receipt_total()}</dt>
					<dd class="tabular-nums" data-testid="care-receipt-total">{money(receipt.totalCents)}</dd>
				</div>
				{#if receipt.refunds.length > 0}
					<div class="flex justify-between">
						<dt class="text-base-content-muted">{m.care_receipt_charged()}</dt>
						<dd class="tabular-nums">{money(receipt.chargedCents)}</dd>
					</div>
					{#each receipt.refunds as refund (refund.number)}
						<div class="flex justify-between">
							<dt class="text-base-content-muted">
								{m.care_receipt_refund({
									number: refund.number,
									status: refundStatusChip(refund.status).label
								})}
							</dt>
							<dd class="tabular-nums">−{money(refund.totalCents)}</dd>
						</div>
					{/each}
				{/if}
			</dl>
			<p class="mt-5 text-[11px] leading-relaxed text-outline">
				{m.care_receipt_issuer({ name: receipt.issuer.name, address: receipt.issuer.address })}
				{m.care_receipt_role()}
			</p>
		</article>

		<section class="rounded-xl border border-card-border bg-base-100 p-5">
			<label class="block">
				<span class="text-sm font-semibold text-base-content">{m.care_receipt_child()}</span>
				<input class="input mt-1 w-full" maxlength="120" bind:value={childName} />
				<span class="mt-1 block text-xs text-base-content-muted">{m.care_receipt_child_hint()}</span
				>
			</label>
			<button
				type="button"
				class="btn btn-primary mt-3"
				disabled={downloading}
				onclick={download}
				data-testid="care-receipt-download"
			>
				<i class="las la-download" aria-hidden="true"></i>
				{m.care_receipt_download()}
			</button>
		</section>

		<section class="rounded-xl border border-card-border bg-base-100 p-5">
			<h2 class="text-sm font-semibold text-base-content">{m.care_receipt_form_title()}</h2>
			<p class="mt-0.5 text-xs text-base-content-muted">{m.care_receipt_form_body()}</p>
			{#if requested}
				<p class="mt-3 text-sm font-semibold text-success">
					{m.care_receipt_form_done({ number: receipt.number })}
				</p>
			{:else}
				<form class="mt-3 flex flex-wrap gap-2" onsubmit={requestForm}>
					<input
						class="input min-w-48 flex-1"
						maxlength="200"
						required
						aria-label={m.care_receipt_form_program()}
						placeholder={m.care_receipt_form_program()}
						bind:value={program}
					/>
					<button type="submit" class="btn btn-outline" disabled={requesting}>
						{m.care_receipt_form_button()}
					</button>
				</form>
			{/if}
		</section>
	{/if}
</div>

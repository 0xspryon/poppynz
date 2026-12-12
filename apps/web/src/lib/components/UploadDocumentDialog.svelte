<script lang="ts">
	/** Upload/replace dialog for a KYC document (provider documents page).
	 * Owns the file + expiry inputs; emits them on submit. Opens while
	 * `target` is set. */
	import type { OnboardingDocument } from '$lib/api/onboarding';
	import {
		addMonthsToDateOnly,
		formatCalendarDate,
		toDateInputValue,
		todayInputValue
	} from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import VscPoliceLinks from '$lib/components/VscPoliceLinks.svelte';

	const ACCEPTED_TYPES = 'application/pdf,image/jpeg,image/png,image/webp';

	interface Props {
		target: OnboardingDocument | null;
		busy?: boolean;
		error?: string;
		onsubmit: (input: {
			file: File;
			expiryDate: string | null;
			/** Only collected for a type that backs safety verification. */
			issuingAuthority?: string;
			documentNumber?: string;
			issuedOn?: string;
		}) => void;
		oncancel: () => void;
	}

	let { target, busy = false, error = '', onsubmit, oncancel }: Props = $props();

	let file = $state<File | null>(null);
	let expiry = $state('');
	// A vulnerable-sector check is the applicant's safety-verification
	// evidence, so it carries provenance an ordinary document does not.
	let issuingAuthority = $state('');
	let documentNumber = $state('');
	let issuedOn = $state('');

	// Writes only — never read state this effect also assigns, or Svelte loops.
	$effect(() => {
		if (target) {
			file = null;
			expiry = '';
			issuingAuthority = '';
			documentNumber = '';
			issuedOn = '';
			expiryOverride = false;
		}
	});

	function onFileChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		file = input.files?.[0] ?? null;
	}

	const needsIssuingDetails = $derived(target?.isSafetyGate === true);
	/** A criminal record check prints no expiry: its issue date decides whether
	 * it is still recent enough, so it is required and bounded. */
	const validForMonths = $derived(target?.validForMonths ?? null);
	const earliestIssuedOn = $derived.by(() => {
		if (validForMonths === null) return undefined;
		const now = new Date();
		return toDateInputValue(
			new Date(now.getFullYear(), now.getMonth() - validForMonths, now.getDate() + 1)
		);
	});

	/** When set, the expiry is the issue date plus this many months (police
	 * checks: the policy window; First Aid: 36), so people who don't know the
	 * rule only give the issue date. The API works it out the same way. */
	const expiresAfterMonths = $derived(target?.expiresAfterMonths ?? null);
	/** First Aid and the like: the card may print its own expiry, which wins. */
	let expiryOverride = $state(false);
	const autoExpiry = $derived(
		expiresAfterMonths !== null && issuedOn !== ''
			? addMonthsToDateOnly(issuedOn, expiresAfterMonths)
			: null
	);
	const period = $derived(
		expiresAfterMonths !== null && expiresAfterMonths >= 24 && expiresAfterMonths % 12 === 0
			? m.verify_period_years({ count: expiresAfterMonths / 12 })
			: m.verify_period_months({ count: expiresAfterMonths ?? 0 })
	);
	/** Police checks: the earliest issue date still inside the window. */
	const earliestGateIssuedOn = $derived.by(() => {
		if (!needsIssuingDetails || expiresAfterMonths === null) return undefined;
		const now = new Date();
		return toDateInputValue(
			new Date(now.getFullYear(), now.getMonth() - expiresAfterMonths, now.getDate() + 1)
		);
	});
	/** A type whose expiry is worked out from the issue date. */
	const autoExpiryType = $derived(
		target?.requiresExpiryDate === true && expiresAfterMonths !== null
	);
	/** The latest expiry the API accepts when one is typed: the type's own
	 * validity from the issue date (from today without one), else 15 years. */
	const latestExpiry = $derived(
		autoExpiryType && expiresAfterMonths !== null
			? addMonthsToDateOnly(issuedOn || todayInputValue(), expiresAfterMonths)
			: addMonthsToDateOnly(todayInputValue(), 15 * 12)
	);

	const canSubmit = $derived(
		file !== null &&
			(!target?.requiresExpiryDate ||
				expiry !== '' ||
				(expiresAfterMonths !== null && issuedOn !== '')) &&
			(validForMonths === null || issuedOn !== '') &&
			(!needsIssuingDetails ||
				(issuingAuthority.trim() !== '' && documentNumber.trim() !== '' && issuedOn !== ''))
	);

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!file || !canSubmit || busy) return;
		onsubmit({
			file,
			// An auto-expiry type sends a typed date only while the override is on.
			expiryDate:
				expiry && (!autoExpiryType || expiryOverride) ? new Date(expiry).toISOString() : null,
			...(needsIssuingDetails
				? {
						issuingAuthority: issuingAuthority.trim(),
						documentNumber: documentNumber.trim(),
						issuedOn
					}
				: issuedOn
					? { issuedOn }
					: {})
		});
	}
</script>

{#if target}
	<div class="modal modal-open" role="dialog" aria-label={m.verify_upload_dialog_label()}>
		<!-- UAT #33: daisyUI's .label doesn't wrap, which pushed the box wider
		     than the window on the Vulnerable Sector Check; cap the width and
		     let every hint wrap. -->
		<form class="modal-box w-full max-w-lg overflow-x-hidden" onsubmit={submit}>
			<h2 class="text-lg font-bold break-words">
				{target.document
					? m.verify_upload_title_replace({ name: target.name })
					: m.verify_upload_title_upload({ name: target.name })}
			</h2>
			<p class="mt-1 text-xs text-base-content-muted">
				{m.verify_upload_hint()}
			</p>

			<fieldset class="fieldset mt-4">
				<legend class="fieldset-legend">{m.verify_upload_file()}</legend>
				<input
					type="file"
					class="file-input w-full"
					accept={ACCEPTED_TYPES}
					onchange={onFileChange}
				/>
			</fieldset>

			{#if needsIssuingDetails}
				<div class="mt-2"><VscPoliceLinks /></div>
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">{m.verify_upload_issuing_authority()}</legend>
					<input
						type="text"
						class="input w-full"
						maxlength="120"
						placeholder={m.verify_upload_issuing_authority_placeholder()}
						bind:value={issuingAuthority}
					/>
				</fieldset>
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">{m.verify_upload_document_number()}</legend>
					<input type="text" class="input w-full" maxlength="60" bind:value={documentNumber} />
				</fieldset>
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">{m.verify_upload_issued_on()}</legend>
					<input
						type="date"
						class="input w-full"
						min={earliestGateIssuedOn}
						max={todayInputValue()}
						bind:value={issuedOn}
					/>
					{#if expiresAfterMonths !== null}
						<p class="label text-xs whitespace-normal" data-testid="auto-expiry">
							{autoExpiry
								? m.verify_upload_valid_until_auto({ date: formatCalendarDate(autoExpiry), period })
								: m.verify_upload_expiry_auto_pending({ period })}
						</p>
						<p class="label text-xs whitespace-normal">{m.verify_upload_review_hint()}</p>
					{/if}
				</fieldset>
			{/if}

			{#if !needsIssuingDetails && validForMonths !== null}
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">{m.verify_upload_issued_on()}</legend>
					<input
						type="date"
						class="input w-full"
						min={earliestIssuedOn}
						max={todayInputValue()}
						required
						bind:value={issuedOn}
					/>
					<p class="label text-xs whitespace-normal">
						{m.verify_upload_check_recent_hint({ months: validForMonths })}
					</p>
					{#if autoExpiry}
						<p class="label text-xs whitespace-normal" data-testid="auto-expiry">
							{m.verify_upload_valid_until_auto({ date: formatCalendarDate(autoExpiry), period })}
						</p>
					{/if}
				</fieldset>
			{:else if !needsIssuingDetails && autoExpiryType}
				<!-- First Aid and the like: the issue date sets the expiry. -->
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">{m.verify_upload_issued_on()}</legend>
					<input
						type="date"
						class="input w-full"
						max={todayInputValue()}
						required={!expiryOverride}
						bind:value={issuedOn}
					/>
					<p class="label text-xs whitespace-normal" data-testid="auto-expiry">
						{autoExpiry && !expiryOverride
							? m.verify_upload_expires_auto({ date: formatCalendarDate(autoExpiry), period })
							: m.verify_upload_expiry_auto_pending({ period })}
					</p>
					<label class="label mt-1 cursor-pointer gap-2 text-xs whitespace-normal">
						<input
							type="checkbox"
							class="checkbox checkbox-xs"
							bind:checked={expiryOverride}
							data-testid="expiry-override"
						/>
						{m.verify_upload_expiry_override()}
					</label>
				</fieldset>
			{:else if !needsIssuingDetails}
				<!-- UAT #31: the issue date as printed on the document. -->
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">{m.verify_upload_issued_on_optional()}</legend>
					<input type="date" class="input w-full" max={todayInputValue()} bind:value={issuedOn} />
				</fieldset>
			{/if}

			{#if autoExpiryType && !needsIssuingDetails && expiryOverride}
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">{m.verify_upload_expiry_on_card()}</legend>
					<input
						type="date"
						class="input w-full"
						min={todayInputValue()}
						max={latestExpiry}
						bind:value={expiry}
					/>
				</fieldset>
			{:else if target.requiresExpiryDate && !autoExpiryType}
				<fieldset class="fieldset mt-2">
					<legend class="fieldset-legend">
						{needsIssuingDetails ? m.verify_upload_valid_until() : m.verify_upload_expiry_date()}
					</legend>
					<input
						type="date"
						class="input w-full"
						min={todayInputValue()}
						max={latestExpiry}
						bind:value={expiry}
					/>
					<p class="label text-xs whitespace-normal">
						{needsIssuingDetails ? m.verify_upload_review_hint() : m.verify_upload_expiry_hint()}
					</p>
				</fieldset>
			{/if}

			{#if error}
				<p role="alert" class="mt-3 text-sm font-medium text-error">{error}</p>
			{/if}

			<div class="modal-action">
				<button type="button" class="btn btn-ghost" onclick={oncancel} disabled={busy}>
					{m.common_cancel()}
				</button>
				<button type="submit" class="btn btn-primary" disabled={!canSubmit || busy}>
					{#if busy}
						<span class="loading loading-spinner loading-sm"></span>
					{/if}
					{target.document ? m.verify_upload_submit_replace() : m.verify_upload_submit_new()}
				</button>
			</div>
		</form>
		<button type="button" class="modal-backdrop" aria-label={m.common_close()} onclick={oncancel}
		></button>
	</div>
{/if}

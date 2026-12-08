<script lang="ts">
	/** Refusing one document: a ready-made reason the applicant reads in their
	 * language, or the admin's own words. Mounted only while open. */
	import {
		documentRejectionCodes,
		documentRejectionLabel,
		documentRejectionText,
		type DocumentRejectionCode
	} from '$lib/document-rejection';
	import { m } from '$lib/paraglide/messages';

	interface Props {
		title: string;
		documentName: string;
		/** How recent a record check must be; null when that does not apply. */
		validForMonths: number | null;
		/** Own words only: a Credibled result has no file to be wrong. */
		ownWordsOnly?: boolean;
		busy?: boolean;
		onconfirm: (rejection: { reasonCode: DocumentRejectionCode; reason: string }) => void;
		oncancel: () => void;
	}

	let {
		title,
		documentName,
		validForMonths,
		ownWordsOnly = false,
		busy = false,
		onconfirm,
		oncancel
	}: Props = $props();

	let picked = $state<DocumentRejectionCode | null>(null);
	let words = $state('');

	const codes = $derived(
		documentRejectionCodes.filter((option) => option !== 'too_old' || validForMonths !== null)
	);
	const code = $derived(ownWordsOnly ? 'other' : picked);
	const complete = $derived(code !== null && (code !== 'other' || words.trim().length > 0));

	function submit(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !complete || code === null) return;
		onconfirm({ reasonCode: code, reason: code === 'other' ? words.trim() : '' });
	}
</script>

<div class="modal modal-open" role="dialog" aria-modal="true" aria-label={title}>
	<form class="modal-box max-w-lg border border-card-border" onsubmit={submit}>
		<h3 class="font-display text-xl font-bold text-base-content">{title}</h3>
		<p class="mt-1 mb-4 text-sm text-base-content-muted">
			{ownWordsOnly ? m.admin_safety_reject_body() : m.admin_requests_reject_doc_body()}
		</p>
		{#if !ownWordsOnly}
			<div class="mb-3 flex flex-col gap-2">
				{#each codes as option (option)}
					<label class="flex cursor-pointer items-center gap-2.5 text-sm">
						<input
							type="radio"
							class="radio radio-sm"
							name="rejection-reason"
							value={option}
							bind:group={picked}
						/>
						{documentRejectionLabel(option)}
					</label>
				{/each}
			</div>
		{/if}
		{#if code === 'other'}
			<textarea
				class="textarea w-full"
				rows="3"
				maxlength="500"
				aria-label={m.doc_rejection_label_other()}
				bind:value={words}
				placeholder={m.admin_requests_reject_doc_placeholder()}
			></textarea>
		{:else if code}
			<p class="rounded-md bg-base-200 px-3 py-2 text-sm text-base-content-muted">
				{documentRejectionText({ code, reason: null, name: documentName, validForMonths })}
			</p>
		{/if}
		<div class="modal-action">
			<button type="button" class="btn btn-ghost" onclick={oncancel} disabled={busy}>
				{m.common_cancel()}
			</button>
			<button type="submit" class="btn btn-error" disabled={busy || !complete}>
				{#if busy}<span class="loading loading-spinner loading-sm"></span>{/if}
				{m.admin_requests_doc_reject()}
			</button>
		</div>
	</form>
	<button
		type="button"
		class="modal-backdrop"
		aria-label={m.common_close()}
		onclick={oncancel}
		disabled={busy}
	></button>
</div>

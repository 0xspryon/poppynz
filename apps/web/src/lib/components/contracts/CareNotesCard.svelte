<script lang="ts">
	/** What makes a respite visit go well, in the family's words (Kay,
	 * 2026-12-11). The family writes it; only the helper on this contract can
	 * read it. It is never on a profile, receipt, email or admin screen. */
	import { getCareNotes, saveCareNotes, type CareNotesInput } from '$lib/api/care-receipts';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let { contractId }: { contractId: string } = $props();

	const FIELDS = [
		{
			key: 'communication',
			label: m.care_notes_communication,
			hint: m.care_notes_communication_hint
		},
		{ key: 'transitions', label: m.care_notes_transitions, hint: m.care_notes_transitions_hint },
		{ key: 'settling', label: m.care_notes_settling, hint: m.care_notes_settling_hint },
		{ key: 'other', label: m.care_notes_other, hint: m.care_notes_other_hint }
	] as const;

	let notes = $state<CareNotesInput>({
		communication: '',
		transitions: '',
		settling: '',
		other: ''
	});
	let canEdit = $state(false);
	let loaded = $state(false);
	let saving = $state(false);
	const empty = $derived(FIELDS.every(({ key }) => notes[key].trim() === ''));

	$effect(() => {
		const id = contractId;
		loaded = false;
		void getCareNotes(id).then((result) => {
			if (id !== contractId || !result.ok) return;
			const { communication, transitions, settling, other } = result.data.notes;
			notes = { communication, transitions, settling, other };
			canEdit = result.data.canEdit;
			loaded = true;
		});
	});

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		saving = true;
		const result = await saveCareNotes(contractId, { ...notes });
		saving = false;
		if (result.ok) toast.success(m.care_notes_saved());
		else toast.error(m.care_notes_error());
	}
</script>

{#if loaded}
	<section
		class="rounded-xl border border-card-border bg-base-100 p-5 print:hidden"
		aria-labelledby="care-notes-title"
		data-testid="care-notes"
	>
		<h2 id="care-notes-title" class="font-display text-base font-bold text-base-content">
			{m.care_notes_title()}
		</h2>
		<p class="mt-0.5 text-xs text-base-content-muted">
			<i class="las la-lock" aria-hidden="true"></i>
			{canEdit ? m.care_notes_private_family() : m.care_notes_private_helper()}
		</p>
		{#if canEdit}
			<form class="mt-3 flex flex-col gap-3" onsubmit={save}>
				{#each FIELDS as field (field.key)}
					<label class="block">
						<span class="text-sm font-semibold text-base-content">{field.label()}</span>
						<textarea
							class="textarea mt-1 w-full"
							rows="2"
							maxlength="1000"
							placeholder={field.hint()}
							bind:value={notes[field.key]}
							data-testid="care-notes-{field.key}"
						></textarea>
					</label>
				{/each}
				<button type="submit" class="btn btn-primary btn-sm self-start" disabled={saving}>
					{m.care_notes_save()}
				</button>
			</form>
		{:else if empty}
			<p class="mt-3 text-sm text-base-content-muted">{m.care_notes_empty()}</p>
		{:else}
			<dl class="mt-3 flex flex-col gap-3 text-sm">
				{#each FIELDS.filter(({ key }) => notes[key].trim() !== '') as field (field.key)}
					<div>
						<dt class="font-semibold text-base-content">{field.label()}</dt>
						<dd class="whitespace-pre-line text-base-content-muted">{notes[field.key]}</dd>
					</div>
				{/each}
			</dl>
		{/if}
	</section>
{/if}

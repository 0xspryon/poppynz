<script lang="ts">
	/** Admin-only: whether a helper is vetted (vouches or an onboarding call),
	 * and the "I met this helper on a video call" action that vets them in
	 * place of vouches. The call notes never reach the helper or families. */
	import { confirmInterview, undoInterview, type HelperVetting } from '$lib/api/helper-vetting';
	import { formatDate } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	interface Props {
		userId: string;
		vetting: HelperVetting;
		note: string | null;
		onchanged: () => Promise<void>;
	}

	let { userId, vetting, note, onchanged }: Props = $props();

	let draft = $state('');
	let busy = $state(false);

	async function confirm() {
		if (busy) return;
		busy = true;
		const result = await confirmInterview(userId, draft.trim() || null);
		if (result.ok) {
			toast.success(m.admin_vetting_confirmed_toast());
			draft = '';
			await onchanged();
		} else {
			toast.error(m.admin_vetting_failed_toast());
		}
		busy = false;
	}

	async function undo() {
		if (busy) return;
		busy = true;
		const result = await undoInterview(userId);
		if (result.ok) {
			toast.success(m.admin_vetting_undone_toast());
			await onchanged();
		} else {
			toast.error(m.admin_vetting_failed_toast());
		}
		busy = false;
	}
</script>

<div class="rounded-lg border border-card-border bg-base-100 p-5">
	<div class="mb-2 flex flex-wrap items-center justify-between gap-2">
		<span class="text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.admin_vetting_heading()}
		</span>
		{#if vetting.satisfied}
			<span
				class="inline-flex items-center gap-1 rounded-pill bg-success-content px-2.5 py-1 text-xs
					font-bold text-success"
			>
				<i class="las la-check-circle" aria-hidden="true"></i>
				{vetting.metOnCall && vetting.metOnCallAt
					? m.admin_vetting_vetted_call({ date: formatDate(vetting.metOnCallAt) })
					: m.admin_vetting_vetted_vouches()}
			</span>
		{:else}
			<span
				class="inline-flex items-center gap-1 rounded-pill bg-warning-content px-2.5 py-1 text-xs
					font-bold text-warning"
			>
				<i class="las la-hourglass-half" aria-hidden="true"></i>
				{m.admin_vetting_not_vetted()}
			</span>
		{/if}
	</div>

	<p class="text-sm text-base-content-muted">{m.admin_vetting_rule()}</p>
	<p class="mt-1 text-sm text-base-content">
		{m.admin_vetting_counts({
			families: vetting.vouchedByFamilies,
			helpers: vetting.vouchedByHelpers
		})}
	</p>

	{#if vetting.metOnCall}
		{#if note}
			<div class="mt-3">
				<span class="text-xs font-semibold text-neutral">{m.admin_vetting_note_label()}</span>
				<p class="mt-0.5 text-sm whitespace-pre-line text-base-content">{note}</p>
			</div>
		{/if}
		<div class="mt-3 flex justify-end">
			<button
				type="button"
				class="btn btn-ghost btn-sm"
				disabled={busy}
				onclick={() => void undo()}
			>
				{#if busy}<span class="loading loading-spinner loading-xs"></span>{/if}
				{m.admin_vetting_undo()}
			</button>
		</div>
	{:else}
		<label class="fieldset mt-3">
			<span class="text-xs font-semibold text-neutral">{m.admin_vetting_note_label()}</span>
			<textarea
				class="textarea min-h-20 w-full"
				maxlength="1000"
				placeholder={m.admin_vetting_note_placeholder()}
				bind:value={draft}
			></textarea>
		</label>
		<div class="mt-2 flex justify-end">
			<button
				type="button"
				class="btn btn-primary btn-sm"
				disabled={busy}
				onclick={() => void confirm()}
			>
				{#if busy}<span class="loading loading-spinner loading-xs"></span>{/if}
				<i class="las la-video" aria-hidden="true"></i>
				{m.admin_vetting_confirm()}
			</button>
		</div>
	{/if}
</div>

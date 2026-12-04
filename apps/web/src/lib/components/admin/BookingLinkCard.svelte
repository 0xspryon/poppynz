<script lang="ts">
	/** Admin setting: the page helpers book their onboarding video call on. */
	import { onMount } from 'svelte';
	import {
		getHelperVettingSettings,
		updateHelperVettingSettings
	} from '$lib/api/helper-vetting';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let saved = $state<string | null>(null);
	let draft = $state('');
	let loaded = $state(false);
	let saving = $state(false);

	const dirty = $derived(draft.trim() !== (saved ?? ''));
	const valid = $derived(draft.trim() === '' || /^https:\/\/\S+$/i.test(draft.trim()));

	onMount(async () => {
		const result = await getHelperVettingSettings();
		if (result.ok) {
			saved = result.data.bookingUrl;
			draft = saved ?? '';
		}
		loaded = true;
	});

	async function save() {
		if (!dirty || saving) return;
		if (!valid) {
			toast.error(m.admin_vetting_booking_invalid());
			return;
		}
		saving = true;
		const result = await updateHelperVettingSettings({ bookingUrl: draft.trim() || null });
		if (result.ok) {
			saved = result.data.bookingUrl;
			draft = saved ?? '';
			toast.success(m.admin_vetting_booking_saved());
		} else {
			toast.error(
				result.error.code === 'INVALID_HELPER_VETTING_SETTINGS'
					? m.admin_vetting_booking_invalid()
					: m.admin_vetting_booking_failed()
			);
		}
		saving = false;
	}
</script>

<div class="rounded-lg border border-card-border bg-base-100 p-4">
	<label class="fieldset">
		<span class="text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.admin_vetting_booking_heading()}
		</span>
		<div class="flex flex-wrap gap-2">
			<input
				type="url"
				class="input min-w-0 flex-1 {valid ? '' : 'input-error'}"
				placeholder={m.admin_vetting_booking_placeholder()}
				maxlength="500"
				disabled={!loaded}
				bind:value={draft}
				onkeydown={(event) => {
					if (event.key === 'Enter') void save();
				}}
			/>
			<button
				type="button"
				class="btn btn-primary"
				disabled={!loaded || !dirty || saving}
				onclick={() => void save()}
			>
				{#if saving}<span class="loading loading-spinner loading-xs"></span>{/if}
				{m.common_save()}
			</button>
		</div>
		<span class="text-xs text-base-content-muted">{m.admin_vetting_booking_hint()}</span>
	</label>
</div>

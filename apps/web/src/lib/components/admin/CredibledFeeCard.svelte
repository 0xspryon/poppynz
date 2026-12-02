<script lang="ts">
	/** The Credibled administration fee, edited in place (UAT). A change
	 * applies to the next quote; payments already started keep their fee. */
	import { onMount } from 'svelte';
	import {
		getCredibledSettings,
		updateCredibledSettings,
		type CredibledSettings
	} from '$lib/api/document-types';
	import { getLocale } from '$lib/locale';
	import { formatMoney } from '$lib/money';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	const symbolAfter = getLocale() === 'fr';

	let settings = $state<CredibledSettings | null>(null);
	let loadFailed = $state(false);
	let feeDollars = $state('');
	let saving = $state(false);

	const show = (value: CredibledSettings) => {
		settings = value;
		feeDollars = (value.adminFeeCents / 100).toFixed(2);
	};

	onMount(() => {
		void getCredibledSettings().then((result) => {
			if (result.ok) show(result.data);
			else loadFailed = true;
		});
	});

	// Round at the boundary — 4.675 must not become 467.4999 cents.
	const parsedCents = $derived.by(() => {
		const parsed = Number.parseFloat(String(feeDollars));
		return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : null;
	});
	const dirty = $derived(
		settings !== null && parsedCents !== null && parsedCents !== settings.adminFeeCents
	);

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (saving || parsedCents === null || !dirty) return;
		saving = true;
		const result = await updateCredibledSettings({ adminFeeCents: parsedCents });
		if (result.ok) {
			show(result.data);
			toast.success(
				m.admin_credibled_fee_saved({ amount: formatMoney(result.data.adminFeeCents) })
			);
		} else {
			toast.error(
				result.error.code === 'FORBIDDEN'
					? m.admin_doctypes_error_forbidden()
					: result.error.code === 'INVALID_CREDIBLED_SETTINGS_INPUT'
						? m.admin_credibled_fee_invalid()
						: m.admin_doctypes_error_retry(),
				{ title: m.admin_credibled_fee_not_saved_title() }
			);
		}
		saving = false;
	}
</script>

<form
	class="mb-6 flex flex-wrap items-end gap-4 rounded-xl border border-credibled-border
		bg-credibled-card p-5"
	onsubmit={save}
>
	<div class="min-w-60 flex-1">
		<h2 class="text-base font-semibold text-base-content">{m.admin_credibled_fee_heading()}</h2>
		<p class="mt-1 text-sm text-base-content-muted">{m.admin_credibled_fee_intro()}</p>
		{#if settings?.source === 'default'}
			<p class="mt-1 text-xs text-base-content-muted">{m.admin_credibled_fee_default_note()}</p>
		{/if}
		{#if loadFailed}
			<p class="mt-1 text-xs font-medium text-error" role="alert">
				{m.admin_credibled_fee_load_failed()}
			</p>
		{/if}
	</div>
	<label class="input w-40">
		<span class="sr-only">{m.admin_credibled_fee_label()}</span>
		{#if !symbolAfter}<span class="text-base-content-muted">$</span>{/if}
		<input
			type="number"
			min="0"
			max="1000"
			step="0.01"
			required
			disabled={settings === null || saving}
			bind:value={feeDollars}
		/>
		{#if symbolAfter}<span class="text-base-content-muted">$</span>{/if}
	</label>
	<button type="submit" class="btn btn-primary" disabled={!dirty || saving}>
		{#if saving}<span class="loading loading-spinner loading-xs"></span>{/if}
		{m.admin_credibled_fee_save()}
	</button>
</form>

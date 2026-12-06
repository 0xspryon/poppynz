<script lang="ts">
	/** "Have you lived outside <country> in the last 5 years?" Other countries'
	 * checks stay hidden unless the applicant says yes and picks the countries;
	 * the API scopes the checklist from the saved answer. */
	import { updateProfile } from '$lib/api/provider-profile';
	import { getLocale } from '$lib/locale';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	interface Props {
		screening: {
			country: string;
			livedAbroadCountries: Array<string> | null;
			abroadCountryOptions: Array<string>;
		};
		onchanged: () => Promise<void>;
	}

	let { screening, onchanged }: Props = $props();

	let answer = $state<'yes' | 'no' | null>(null);
	let selected = $state<Array<string>>([]);
	let saving = $state(false);

	$effect(() => {
		const saved = screening.livedAbroadCountries;
		answer = saved === null ? null : saved.length > 0 ? 'yes' : 'no';
		selected = saved ?? [];
	});

	const regionNames = new Intl.DisplayNames([getLocale()], { type: 'region' });
	// The residence country comes from a free-text profile field, so it may
	// not be a region code (`of` throws a RangeError on e.g. "FRANCE"): show
	// anything that isn't one as written.
	const label = (code: string) =>
		code === 'OTHER'
			? m.verify_abroad_other()
			: /^[A-Z]{2}$/.test(code)
				? (regionNames.of(code) ?? code)
				: code;

	async function save(countries: Array<string>) {
		if (saving) return;
		saving = true;
		const result = await updateProfile({ livedAbroadCountries: countries });
		if (result.ok) {
			toast.success(m.verify_abroad_saved());
			await onchanged();
		} else {
			toast.error(m.common_error_generic());
		}
		saving = false;
	}

	function choose(next: 'yes' | 'no') {
		answer = next;
		if (next === 'no') void save([]);
	}
</script>

{#if screening.abroadCountryOptions.length > 0}
	<fieldset class="mb-4 rounded-[10px] border border-card-border bg-base-100 p-4">
		<legend class="px-1 text-sm font-semibold text-base-content">
			{m.verify_abroad_question({ country: label(screening.country) })}
		</legend>
		<p class="text-xs text-base-content-muted">{m.verify_abroad_hint()}</p>
		<div class="mt-2 flex gap-2">
			{#each [{ key: 'yes', text: m.common_yes() }, { key: 'no', text: m.common_no() }] as option (option.key)}
				<button
					type="button"
					class="btn btn-sm {answer === option.key ? 'btn-secondary' : 'btn-outline'}"
					disabled={saving}
					onclick={() => choose(option.key as 'yes' | 'no')}
				>
					{option.text}
				</button>
			{/each}
		</div>
		{#if answer === 'yes'}
			<div class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
				{#each screening.abroadCountryOptions as code (code)}
					<label class="flex items-center gap-2 text-sm">
						<input
							type="checkbox"
							class="checkbox checkbox-sm"
							value={code}
							bind:group={selected}
						/>
						{label(code)}
					</label>
				{/each}
			</div>
			<button
				type="button"
				class="btn btn-sm btn-primary mt-3"
				disabled={saving || selected.length === 0}
				onclick={() => void save(selected)}
			>
				{m.verify_abroad_save()}
			</button>
		{/if}
	</fieldset>
{/if}

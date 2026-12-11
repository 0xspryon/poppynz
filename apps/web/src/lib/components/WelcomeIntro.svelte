<script lang="ts">
	/** A short story of what Poppynz is, before we ask for anything. Shown
	 * while getting started isn't finished, until the person dismisses it
	 * (remembered per account on this browser). */
	import { browser } from '$app/environment';
	import { getSession } from '$lib/api/profile';
	import { REVIEW_BUSINESS_DAYS } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import { onboarding } from '$lib/onboarding.svelte';

	interface Props {
		role: 'family' | 'service-provider';
	}

	let { role }: Props = $props();

	// Per account, so someone else signing in on this browser starts fresh.
	const account = browser ? (getSession()?.email ?? null) : null;
	const key = account ? `poppynz.welcome-intro-dismissed.${account}` : null;
	let dismissed = $state(false);

	$effect(() => {
		dismissed = browser && key !== null && localStorage.getItem(key) === '1';
	});

	function dismiss() {
		dismissed = true;
		if (browser && key) localStorage.setItem(key, '1');
	}

	const visible = $derived(onboarding.active && !dismissed);
</script>

{#if visible}
	<section
		class="mb-6 flex gap-4 rounded-xl border border-card-border bg-base-100 p-5 lg:p-6"
		aria-labelledby="welcome-intro-title"
		data-testid="welcome-intro"
	>
		<img src="/logo-mark.svg" alt="" class="hidden size-12 shrink-0 sm:block" />
		<div class="min-w-0 flex-1">
			<h2 id="welcome-intro-title" class="font-display text-lg font-bold text-base-content">
				{m.welcome_intro_title()}
			</h2>
			<p class="mt-1.5 text-sm text-base-content">
				{role === 'family' ? m.welcome_intro_family_story() : m.welcome_intro_helper_story()}
			</p>
			<p class="mt-2 text-sm text-base-content-muted">{m.welcome_intro_octopus()}</p>
			<p class="mt-3 text-sm text-base-content">
				<span class="font-semibold">{m.welcome_intro_next_label()}</span>
				{role === 'family'
					? m.welcome_intro_family_next({ days: REVIEW_BUSINESS_DAYS })
					: m.welcome_intro_helper_next({ days: REVIEW_BUSINESS_DAYS })}
			</p>
			<button type="button" class="btn btn-sm btn-primary mt-4" onclick={dismiss}>
				{m.welcome_intro_dismiss()}
			</button>
		</div>
	</section>
{/if}

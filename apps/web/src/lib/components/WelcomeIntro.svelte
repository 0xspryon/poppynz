<script lang="ts">
	/** A short story of what Poppynz is, before we ask for anything. Shown
	 * while getting started isn't finished, until the person dismisses it
	 * (remembered per account on this browser). */
	import { browser } from '$app/environment';
	import { resolve } from '$app/paths';
	import { getPoints, type PointsSummary } from '$lib/api/points';
	import { getSession } from '$lib/api/profile';
	import { formatPoints, rewardLabel } from '$lib/points';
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

	/** The Eight Arms Club rules and this role's rewards, read live so the
	 * amounts here always match the club page. Hidden until loaded. */
	let club = $state<PointsSummary | null>(null);
	let clubRequested = false;
	$effect(() => {
		if (!visible || clubRequested) return;
		clubRequested = true;
		void getPoints().then((result) => {
			if (result.ok) club = result.data;
		});
	});
	const clubHref = $derived(
		role === 'family' ? resolve('/family/points') : resolve('/service-provider/points')
	);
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
			{#if club}
				<div class="mt-4 rounded-lg bg-accent/10 p-4" data-testid="welcome-club">
					<div class="text-sm font-bold text-base-content">
						<i class="las la-heart text-accent" aria-hidden="true"></i>
						{m.welcome_club_title()}
					</div>
					<p class="mt-1 text-sm text-base-content">{m.welcome_club_body()}</p>
					<ul class="mt-2 flex flex-col gap-1 text-sm text-base-content-muted">
						<li>
							{m.welcome_club_profile({
								points: formatPoints(club.rules.profileApprovedPoints),
								fast: formatPoints(club.rules.profileFastPoints),
								days: club.rules.profileFastDays
							})}
						</li>
						<li>
							{m.welcome_club_invite({ points: formatPoints(club.rules.referralSignupPoints) })}
						</li>
						<li>{m.welcome_club_care({ points: formatPoints(club.rules.pointsPerPaidHour) })}</li>
						{#each club.rewards as reward (reward.key)}
							<li>
								{m.welcome_club_reward({
									points: formatPoints(reward.points),
									reward: rewardLabel(reward.key)
								})}
							</li>
						{/each}
					</ul>
					<a href={clubHref} class="link mt-2 inline-block text-sm font-semibold text-primary"
						>{m.welcome_club_link()}</a
					>
				</div>
			{/if}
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

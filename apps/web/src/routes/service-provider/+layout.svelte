<script lang="ts">
	import { browser } from '$app/environment';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { syncLocaleWithProfile } from '$lib/locale-sync';
	import { fetchSession, getSession, type MockSession } from '$lib/api/profile';
	import { landingPathFor } from '$lib/role-landing';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import ImpersonationBanner from '$lib/components/ImpersonationBanner.svelte';
	import MobileNavDrawer from '$lib/components/MobileNavDrawer.svelte';
	import PointsBadge from '$lib/components/PointsBadge.svelte';
	import OnboardingGuide from '$lib/components/OnboardingGuide.svelte';
	import RealtimeNotifications from '$lib/components/RealtimeNotifications.svelte';
	import SidebarNav, { type SidebarItem } from '$lib/components/SidebarNav.svelte';
	import TcGate from '$lib/components/TcGate.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import { contractsBadge } from '$lib/contracts-badge.svelte';
	import { notifications } from '$lib/notifications.svelte';
	import { onboarding } from '$lib/onboarding.svelte';
	import { withGettingStarted } from '$lib/onboarding-steps';
	import { payoutsBadge } from '$lib/payouts-badge.svelte';
	import { unread } from '$lib/unread.svelte';
	import { m } from '$lib/paraglide/messages';
	import { onMount, type Snippet } from 'svelte';

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();
	let authorized = $state(false);
	let drawerOpen = $state(false);
	/** Measured height of the impersonation bar, so the sticky sidebar can sit
	 * just beneath it (the bar is sticky on desktop too). */
	let bannerHeight = $state(0);
	// The pink Verification badge mirrors the current onboarding warnings.
	const missingDocuments = $derived(
		onboarding.helper?.warnings.missingRequiredDocuments.length ?? 0
	);
	let session = $state<MockSession | null>(browser ? getSession() : null);

	onMount(() => {
		void fetchSession().then((fresh) => {
			session = fresh;
			if (fresh?.role === 'service-provider') {
				authorized = true;
				void syncLocaleWithProfile();
				void onboarding.start('service-provider', fresh.email);
			} else {
				void goto(resolve(landingPathFor(fresh?.role) ?? '/auth/sign-in'));
			}
		});
	});

	$effect(() => {
		if (authorized) {
			void payoutsBadge.refresh();
		}
	});

	// An admin's approval decision changes the journey; the page shows the toast.
	onMount(() => {
		const unsubscribers = [
			notifications.on('approval.decided', () => void onboarding.refresh()),
			notifications.on('approval.revoked', () => void onboarding.refresh())
		];
		return () => {
			for (const unsubscribe of unsubscribers) unsubscribe();
		};
	});

	// Refresh on every move between pages (e.g. right after an upload).
	afterNavigate(() => {
		if (authorized) {
			void onboarding.refresh();
			void unread.refresh();
			void contractsBadge.refresh();
			void payoutsBadge.refresh();
		}
	});

	const email = $derived(session?.email ?? m.nav_email_fallback_provider());
	const impersonated = $derived(session?.impersonatedBy != null);
	const initial = $derived(email.charAt(0).toUpperCase());

	// Kay, 2026-12-11: Account first so it's easy to find (home, profile and
	// payouts), then the getting-started pages, then everyday work, then the
	// community pages. Documents, safety check and approval live on Verification.
	const groupAccount = m.nav_group_account();
	const groupGetStarted = m.nav_group_get_started();
	const groupYourPoppynz = m.nav_group_your_poppynz();
	const groupCommunity = m.nav_group_community();
	const baseItems: Array<SidebarItem> = $derived([
		{
			href: resolve('/service-provider/dashboard'),
			label: m.nav_home(),
			icon: 'la-home',
			group: groupAccount
		},
		{
			href: resolve('/service-provider/profile'),
			label: m.nav_profile(),
			icon: 'la-user',
			group: groupAccount
		},
		{
			href: resolve('/service-provider/payouts'),
			label: m.nav_payouts(),
			icon: 'la-wallet',
			badge: payoutsBadge.needsSetup ? '!' : undefined,
			group: groupAccount
		},
		{
			href: resolve('/service-provider/services'),
			label: m.nav_services_rates(),
			icon: 'la-heart',
			group: groupGetStarted
		},
		{
			href: resolve('/service-provider/verification'),
			label: m.nav_verification(),
			icon: 'la-shield-alt',
			badge: missingDocuments,
			group: groupGetStarted
		},
		{
			href: resolve('/service-provider/find'),
			label: m.nav_find_families(),
			icon: 'la-search',
			group: groupYourPoppynz
		},
		{
			href: resolve('/service-provider/messages'),
			label: m.nav_messages(),
			icon: 'la-comment',
			badge: unread.count,
			group: groupYourPoppynz
		},
		{
			href: resolve('/service-provider/contracts'),
			label: m.nav_contracts(),
			icon: 'la-file-signature',
			badge: contractsBadge.count,
			group: groupYourPoppynz
		},
		{
			href: resolve('/service-provider/points'),
			label: m.nav_points(),
			icon: 'la-star',
			group: groupCommunity
		},
		{
			href: resolve('/service-provider/referrals'),
			label: m.nav_referrals(),
			icon: 'la-user-plus',
			group: groupCommunity
		},
		{
			href: resolve('/service-provider/vouches'),
			label: m.nav_vouch_requests(),
			icon: 'la-handshake',
			group: groupCommunity
		}
	]);
	// Getting started entry and "To do" badge until onboarding is finished.
	const items = $derived(
		withGettingStarted('service-provider', baseItems, onboarding.journey, groupGetStarted)
	);
</script>

{#if authorized}
	{#if impersonated && session}
		<div class="lg:sticky lg:top-0 lg:z-40" bind:clientHeight={bannerHeight}>
			<ImpersonationBanner {session} />
		</div>
	{/if}
	<div
		class="flex min-h-screen bg-base-200"
		style:--nav-top="{impersonated && session ? bannerHeight : 0}px"
	>
		<!-- Sticky, viewport-tall column: the page scrolls on its own while the
			 sidebar (and its sign-out block) stays in view. -->
		<aside
			class="sticky top-(--nav-top) hidden h-[calc(100dvh-var(--nav-top))] w-[250px] shrink-0
				flex-col gap-1 bg-secondary p-5 lg:flex"
		>
			<SidebarNav
				kicker={m.nav_role_helper()}
				{items}
				{email}
				roleLabel={m.nav_role_helper()}
				{impersonated}
			/>
		</aside>

		<div class="flex min-w-0 flex-1 flex-col">
			<!-- Mobile header: no bottom tabs; the avatar opens the nav drawer. -->
			<header
				class="flex items-center justify-between border-b border-card-border bg-base-100 px-gutter
					py-3 lg:hidden"
			>
				<BrandMark />
				<div class="flex items-center gap-2">
					<PointsBadge href={resolve('/service-provider/points')} compact />
					<button
						type="button"
						class="flex size-8 items-center justify-center rounded-full bg-secondary text-sm
						font-bold text-secondary-content"
						aria-label={m.nav_open()}
						onclick={() => (drawerOpen = true)}
					>
						{initial}
					</button>
				</div>
			</header>

			<!-- Desktop: the points count sits at the top right of every page. -->
			<div class="hidden justify-end px-10 pt-5 lg:flex">
				<PointsBadge href={resolve('/service-provider/points')} />
			</div>

			<main class="min-w-0 flex-1 p-gutter lg:px-10 lg:pt-2 lg:pb-8">
				<OnboardingGuide role="service-provider" />
				{@render children()}
			</main>
		</div>
	</div>

	<MobileNavDrawer
		open={drawerOpen}
		onclose={() => (drawerOpen = false)}
		kicker={m.nav_role_helper()}
		{items}
		{email}
		roleLabel={m.nav_role_helper()}
		{impersonated}
	/>

	<TcGate />
	<RealtimeNotifications role="service-provider" />
{/if}

<ToastHost />

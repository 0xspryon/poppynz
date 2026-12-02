<script lang="ts">
	/** The accountant area: the tax configuration and its reports, and the
	 * books (reimbursements, money reports, reconciliation — Tier 3 step 5).
	 * Open to anyone holding one of its permissions — the accountant and
	 * admins alike — never decided by role; each link by its permission. */
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { syncLocaleWithProfile } from '$lib/locale-sync';
	import { fetchSession, getSession, type MockSession } from '$lib/api/profile';
	import { getAccountantAccess, type AccountantAccess } from '$lib/api/accountant';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import ImpersonationBanner from '$lib/components/ImpersonationBanner.svelte';
	import MobileNavDrawer from '$lib/components/MobileNavDrawer.svelte';
	import SidebarNav, { type SidebarItem } from '$lib/components/SidebarNav.svelte';
	import ToastHost from '$lib/components/ToastHost.svelte';
	import { m } from '$lib/paraglide/messages';
	import { onMount, type Snippet } from 'svelte';

	interface Props {
		children: Snippet;
	}

	let { children }: Props = $props();
	let access = $state<AccountantAccess | null>(null);
	let drawerOpen = $state(false);
	/** Measured height of the impersonation bar, so the sticky sidebar can sit
	 * just beneath it (the bar is sticky on desktop too). */
	let bannerHeight = $state(0);
	let session = $state<MockSession | null>(browser ? getSession() : null);

	onMount(() => {
		void (async () => {
			const fresh = await fetchSession();
			session = fresh;
			if (!fresh) {
				await goto(resolve('/auth/sign-in'));
				return;
			}
			const result = await getAccountantAccess();
			if (
				result.ok &&
				(result.data.taxRead ||
					result.data.taxReport ||
					result.data.reimbursementsRead ||
					result.data.reconciliationRead ||
					result.data.cardDisputeFinance)
			) {
				access = result.data;
				void syncLocaleWithProfile();
			} else {
				await goto(resolve('/'));
			}
		})();
	});

	const email = $derived(session?.email ?? '');
	const initial = $derived(email.charAt(0).toUpperCase());
	const isAdmin = $derived(session?.role === 'admin');
	// An admin driving the accountant's session (12d): the same pink bar and
	// stop button as every other impersonated user.
	const impersonated = $derived(session?.impersonatedBy != null);

	const groupTax = m.nav_group_tax();
	const groupBooks = m.nav_group_books();
	const items = $derived<Array<SidebarItem>>([
		...(access?.taxRead
			? [
					{
						href: resolve('/accountant/rates'),
						label: m.nav_tax_rates(),
						icon: 'la-percent',
						group: groupTax
					},
					{
						href: resolve('/accountant/treatments'),
						label: m.nav_tax_treatments(),
						icon: 'la-sitemap',
						group: groupTax
					},
					{
						href: resolve('/accountant/registrations'),
						label: m.nav_tax_registrations(),
						icon: 'la-id-card',
						group: groupTax
					},
					{
						href: resolve('/accountant/audit'),
						label: m.nav_tax_audit_log(),
						icon: 'la-history',
						group: groupTax
					}
				]
			: []),
		...(access?.taxReport
			? [
					{
						href: resolve('/accountant/reports'),
						label: m.nav_tax_reports(),
						icon: 'la-file-invoice-dollar',
						group: groupTax
					}
				]
			: []),
		// Tier 3 step 5: the books, each by its permission.
		...(access?.reimbursementsRead
			? [
					// UAT: every payment — background checks and bookings — by payer.
					{
						href: resolve('/accountant/payments'),
						label: m.nav_payments(),
						icon: 'la-receipt',
						group: groupBooks
					},
					{
						href: resolve('/accountant/reimbursements'),
						label: m.nav_reimbursements(),
						icon: 'la-exchange-alt',
						group: groupBooks
					},
					{
						href: resolve('/accountant/money-reports'),
						label: m.nav_money_reports(),
						icon: 'la-chart-bar',
						group: groupBooks
					}
				]
			: []),
		...(access?.reconciliationRead
			? [
					{
						href: resolve('/accountant/reconciliation'),
						label: m.nav_reconciliation(),
						icon: 'la-check-double',
						group: groupBooks
					}
				]
			: []),
		// Failed session refunds land with the accountant too (permission
		// `refundQueue`, held by accountants and admins).
		...(access?.refundQueue
			? [
					{
						href: resolve('/accountant/refunds'),
						label: m.nav_admin_refunds(),
						icon: 'la-undo-alt',
						group: groupBooks
					}
				]
			: []),
		// Card disputes and what Poppynz bears, read-only (permission
		// `cardDispute: read, finance`).
		...(access?.cardDisputeFinance
			? [
					{
						href: resolve('/accountant/card-disputes'),
						label: m.nav_admin_card_disputes(),
						icon: 'la-exclamation-triangle',
						group: groupBooks
					}
				]
			: []),
		...(isAdmin
			? [{ href: resolve('/admin'), label: m.nav_admin_console(), icon: 'la-arrow-left' }]
			: [])
	]);
	const roleLabel = $derived(isAdmin ? m.nav_role_administrator() : m.nav_role_accountant());
</script>

{#if access}
	{#if impersonated && session}
		<div class="lg:sticky lg:top-0 lg:z-40" bind:clientHeight={bannerHeight}>
			<ImpersonationBanner {session} />
		</div>
	{/if}
	<div
		class="flex min-h-screen bg-base-200"
		style:--nav-top="{impersonated && session ? bannerHeight : 0}px"
	>
		<aside
			class="sticky top-(--nav-top) hidden h-[calc(100dvh-var(--nav-top))] w-[250px] shrink-0
				flex-col gap-1 bg-secondary p-5 lg:flex"
		>
			<SidebarNav kicker={m.nav_role_accountant()} {items} {email} {roleLabel} {impersonated} />
		</aside>

		<div class="flex min-w-0 flex-1 flex-col">
			<header
				class="flex items-center justify-between border-b border-card-border bg-base-100 px-gutter
					py-3 lg:hidden"
			>
				<span class="flex items-center gap-2">
					<BrandMark />
					<span
						class="rounded-sm bg-secondary px-1.5 py-0.5 text-[9px] font-semibold tracking-widest
							text-secondary-content uppercase"
					>
						{m.nav_role_accountant()}
					</span>
				</span>
				<button
					type="button"
					class="flex size-8 items-center justify-center rounded-full bg-primary text-sm
						font-bold text-primary-content"
					aria-label={m.nav_open()}
					onclick={() => (drawerOpen = true)}
				>
					{initial}
				</button>
			</header>

			<main class="min-w-0 flex-1 p-gutter lg:px-10 lg:py-8">
				{@render children()}
			</main>
		</div>
	</div>

	<MobileNavDrawer
		open={drawerOpen}
		onclose={() => (drawerOpen = false)}
		kicker={m.nav_role_accountant()}
		{items}
		{email}
		{roleLabel}
		{impersonated}
	/>
{/if}

<ToastHost />

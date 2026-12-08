<script lang="ts" module>
	import type { ResolvedPathname } from '$app/types';

	export interface SidebarItem {
		/** A resolve()d pathname — keeps `svelte/no-navigation-without-resolve` satisfied. */
		href: ResolvedPathname;
		label: string;
		icon: string;
		/** Pink attention badge: a count (e.g. missing documents) or a short
		 * marker such as '!'; hidden when falsy. */
		badge?: number | string;
		/** Section heading shown above the first item of each run of the same
		 * group (e.g. "Get started"); ungrouped items render without one. */
		group?: string;
	}
</script>

<script lang="ts">
	/** Inner column of the navy sidebar — shared by the desktop aside and the
	 * mobile drawer (design 9a: brand, role kicker, nav items with optional
	 * attention badge, language toggle + user card pinned at the bottom). */
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { signOut } from '$lib/api/auth';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import LangToggle from '$lib/components/LangToggle.svelte';
	import { m } from '$lib/paraglide/messages';

	interface Props {
		/** Uppercase kicker under the brand, e.g. "Helper" / "Admin console". */
		kicker: string;
		items: Array<SidebarItem>;
		email: string;
		roleLabel: string;
		/** Called after a nav item is clicked (the drawer closes itself with this). */
		onnavigate?: () => void;
		/** When set, renders a close button next to the brand (drawer variant). */
		onclose?: () => void;
		/** Pink user-card treatment while an admin impersonates this user (12d). */
		impersonated?: boolean;
	}

	let { kicker, items, email, roleLabel, onnavigate, onclose, impersonated }: Props = $props();

	const initial = $derived(email.charAt(0).toUpperCase() || '?');

	let signingOut = $state(false);

	async function handleSignOut() {
		if (signingOut) return;
		signingOut = true;
		await signOut();
		await goto(resolve('/auth/sign-in'));
	}
</script>

<div class="flex shrink-0 items-center justify-between px-2.5 pb-2">
	<BrandMark tone="dark" />
	{#if onclose}
		<button
			type="button"
			class="flex size-8 items-center justify-center rounded-full bg-secondary-content/10
				text-secondary-content-muted transition-colors hover:text-secondary-content"
			aria-label={m.nav_close()}
			onclick={onclose}
		>
			<i class="las la-times text-lg" aria-hidden="true"></i>
		</button>
	{/if}
</div>
<div
	class="shrink-0 px-2.5 pb-4 text-[10px] font-semibold tracking-[0.14em] text-primary-soft uppercase"
>
	{kicker}
</div>

<!-- Only the links scroll when they outgrow the column; the brand above and the
	 language toggle / user card / sign out below stay pinned in view. -->
<nav class="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto" aria-label={m.nav_main_label()}>
	{#each items as item, index (item.href)}
		{@const active = page.url.pathname.startsWith(item.href)}
		{#if item.group && item.group !== items[index - 1]?.group}
			<div
				class="px-3 pb-1 text-[10px] font-semibold tracking-[0.14em] text-secondary-content-faint
				uppercase {index === 0 ? '' : 'pt-4'}"
			>
				{item.group}
			</div>
		{/if}
		<a
			href={item.href}
			class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors
			{active
				? 'bg-primary/20 text-secondary-content'
				: 'text-secondary-content-muted hover:bg-primary/10 hover:text-secondary-content'}"
			aria-current={active ? 'page' : undefined}
			onclick={onnavigate}
		>
			<i class="las {item.icon} text-lg" aria-hidden="true"></i>
			{item.label}
			{#if item.badge}
				<span
					class="ml-auto shrink-0 rounded-pill bg-accent px-2 py-0.5 text-[10px] font-bold
						whitespace-nowrap text-accent-content"
				>
					{item.badge}
				</span>
			{/if}
		</a>
	{/each}
</nav>

<div class="flex shrink-0 flex-col gap-3.5 pt-2">
	<div class="flex justify-center">
		<LangToggle tone="dark" />
	</div>
	<div
		class="flex items-center gap-2.5 rounded-lg p-2.5
			{impersonated ? 'border border-accent/50 bg-accent/25' : 'bg-secondary-content/10'}"
	>
		<span
			class="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold
				{impersonated ? 'bg-accent text-accent-content' : 'bg-primary text-primary-content'}"
		>
			{initial}
		</span>
		<div class="min-w-0 leading-tight">
			<div class="truncate text-xs font-semibold text-secondary-content">{email}</div>
			<div
				class="text-[11px] {impersonated ? 'text-warning-content' : 'text-secondary-content-faint'}"
			>
				{impersonated ? m.nav_impersonated_by_admin() : roleLabel}
			</div>
		</div>
	</div>
	<button
		type="button"
		class="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold
			text-secondary-content-muted transition-colors hover:bg-primary/10
			hover:text-secondary-content disabled:opacity-60"
		onclick={handleSignOut}
		disabled={signingOut}
	>
		<i class="las la-sign-out-alt text-lg" aria-hidden="true"></i>
		{signingOut ? m.nav_signing_out() : m.common_sign_out()}
	</button>
</div>

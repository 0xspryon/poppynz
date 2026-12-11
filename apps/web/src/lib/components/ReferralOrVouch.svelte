<script lang="ts">
	/** "Invite or vouch?": the difference between bringing someone to Poppynz
	 * and personally vouching for a helper, side by side, with a link to the
	 * other page. On the Referrals and Vouch requests pages. */
	import { m } from '$lib/paraglide/messages';

	interface Props {
		/** The page this sits on; the other card links away. */
		current: 'referrals' | 'vouches';
		referralsHref: string;
		vouchesHref: string;
	}

	let { current, referralsHref, vouchesHref }: Props = $props();
</script>

<section
	class="mb-5 grid gap-3 sm:grid-cols-2"
	aria-label={m.invite_or_vouch_label()}
	data-testid="invite-or-vouch"
>
	<div
		class="rounded-xl border p-4 {current === 'referrals'
			? 'border-primary/40 bg-primary/5'
			: 'border-card-border bg-base-100'}"
	>
		<div class="flex items-center gap-2 text-sm font-bold text-base-content">
			<i class="las la-user-plus text-lg text-primary" aria-hidden="true"></i>
			{m.invite_or_vouch_invite_title()}
		</div>
		<p class="mt-1 text-sm text-base-content-muted">{m.invite_or_vouch_invite_body()}</p>
		{#if current !== 'referrals'}
			<a href={referralsHref} class="link mt-2 inline-block text-sm font-semibold text-primary"
				>{m.invite_or_vouch_invite_link()}</a
			>
		{/if}
	</div>
	<div
		class="rounded-xl border p-4 {current === 'vouches'
			? 'border-primary/40 bg-primary/5'
			: 'border-card-border bg-base-100'}"
	>
		<div class="flex items-center gap-2 text-sm font-bold text-base-content">
			<i class="las la-handshake text-lg text-primary" aria-hidden="true"></i>
			{m.invite_or_vouch_vouch_title()}
		</div>
		<p class="mt-1 text-sm text-base-content-muted">{m.invite_or_vouch_vouch_body()}</p>
		{#if current !== 'vouches'}
			<a href={vouchesHref} class="link mt-2 inline-block text-sm font-semibold text-primary"
				>{m.invite_or_vouch_vouch_link()}</a
			>
		{/if}
	</div>
	<p class="text-xs text-base-content-muted sm:col-span-2">{m.invite_or_vouch_together()}</p>
</section>

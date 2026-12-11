<script lang="ts">
	/** "Know a great helper?": asks members to invite people they trust, the
	 * way the network grows. Opens the invite screen. */
	import { m } from '$lib/paraglide/messages';

	interface Props {
		href: string;
		role: 'family' | 'service-provider';
	}

	let { href, role }: Props = $props();
</script>

<section
	class="flex flex-wrap items-center gap-4 rounded-xl border border-card-border bg-base-100 p-5"
	data-testid="invite-nudge"
>
	<span
		class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
		aria-hidden="true"
	>
		<i class="las la-user-friends text-2xl"></i>
	</span>
	<div class="min-w-48 flex-1">
		<div class="font-display text-base font-bold text-base-content">
			{role === 'service-provider' ? m.invite_nudge_title_helper() : m.invite_nudge_title_family()}
		</div>
		<p class="mt-0.5 text-sm text-base-content-muted">
			{m.invite_nudge_body()}
		</p>
	</div>
	<a {href} class="btn btn-primary btn-sm">{m.invite_nudge_button()}</a>
</section>

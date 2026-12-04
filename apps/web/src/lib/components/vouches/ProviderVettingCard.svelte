<script lang="ts">
	/** The helper's side of vetting: approval needs 2 helpers, or a family
	 * and a helper, to vouch — or an onboarding video call with the team. */
	import type { HelperVetting } from '$lib/api/helper-vetting';
	import { m } from '$lib/paraglide/messages';

	interface Props {
		vetting: HelperVetting;
		bookingUrl: string | null;
	}

	let { vetting, bookingUrl }: Props = $props();
</script>

<div class="rounded-lg border border-card-border bg-base-100 p-5 shadow-card">
	<h3 class="font-display text-base font-bold text-base-content">
		{m.provider_vetting_heading()}
	</h3>

	{#if vetting.satisfied}
		<p
			class="mt-2 inline-flex items-center gap-1.5 rounded-pill bg-success-content px-3 py-1.5
				text-sm font-semibold text-success"
		>
			<i class="las la-check-circle" aria-hidden="true"></i>
			{vetting.via === 'interview' ? m.provider_vetting_done_call() : m.provider_vetting_done_vouches()}
		</p>
	{:else}
		<p class="mt-1 text-sm text-base-content-muted">{m.provider_vetting_intro()}</p>
		<ul class="mt-3 space-y-3">
			<li class="flex items-start gap-2.5">
				<i class="las la-user-friends mt-0.5 text-lg text-primary" aria-hidden="true"></i>
				<div class="text-sm">
					<p class="text-base-content">{m.provider_vetting_option_vouches()}</p>
					<p class="text-base-content-muted">
						{m.provider_vetting_progress({
							families: vetting.vouchedByFamilies,
							helpers: vetting.vouchedByHelpers
						})}
					</p>
				</div>
			</li>
			<li class="flex items-start gap-2.5">
				<i class="las la-video mt-0.5 text-lg text-primary" aria-hidden="true"></i>
				<div class="text-sm">
					<p class="text-base-content">{m.provider_vetting_option_call()}</p>
					{#if bookingUrl}
						<a
							class="btn mt-2 btn-sm btn-primary"
							href={bookingUrl}
							target="_blank"
							rel="noopener noreferrer"
						>
							<i class="las la-calendar-check" aria-hidden="true"></i>
							{m.provider_vetting_book()}
						</a>
					{:else}
						<p class="text-base-content-muted">{m.provider_vetting_no_link()}</p>
					{/if}
				</div>
			</li>
		</ul>
	{/if}
</div>

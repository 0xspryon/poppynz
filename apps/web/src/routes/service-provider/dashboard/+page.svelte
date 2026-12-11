<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import { submitApprovalRequest, type SubmitApprovalRequestError } from '$lib/api/onboarding';
	import GettingStartedCard from '$lib/components/GettingStartedCard.svelte';
	import WelcomeIntro from '$lib/components/WelcomeIntro.svelte';
	import InviteNudge from '$lib/components/InviteNudge.svelte';
	import MajordomoCard from '$lib/components/MajordomoCard.svelte';
	import type { ApprovalBlocker } from '$lib/components/verification/error-messages';
	import SubmitBlockersDialog from '$lib/components/verification/SubmitBlockersDialog.svelte';
	import { onboarding } from '$lib/onboarding.svelte';
	import { OPEN_PARAM } from '$lib/onboarding-steps';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	const RETRY_MESSAGE = m.common_error_generic();

	// The layout loads the journey into the shared store and refreshes it on
	// every navigation; this page only reads it.
	const hub = $derived(onboarding.role === 'service-provider' ? onboarding.helper : null);
	const loading = $derived(hub === null && !onboarding.failed);
	let submitting = $state(false);
	/** What the server says is still missing, after a refused submit. */
	let blockers = $state<ReadonlyArray<ApprovalBlocker> | null>(null);

	// The sidebar's Getting started entry lands here with ?getting-started to
	// bring back a card the helper closed.
	// Scroll once the card is actually there (the journey may still be loading).
	let scrollToCard = $state(false);
	function reveal() {
		onboarding.show();
		scrollToCard = true;
	}
	// Read on arrival, before anything (this page syncs its search to the
	// URL) can rewrite the address; later visits come through afterNavigate.
	const openOnArrival = page.url.searchParams.has(OPEN_PARAM);
	onMount(() => {
		if (openOnArrival) reveal();
	});
	afterNavigate(({ to }) => {
		if (to?.url.searchParams.has(OPEN_PARAM)) reveal();
	});
	$effect(() => {
		if (!scrollToCard || !showCard) return;
		scrollToCard = false;
		void tick().then(() =>
			document.getElementById('getting-started')?.scrollIntoView({ block: 'start' })
		);
	});

	function submitErrorText(error: SubmitApprovalRequestError): string {
		switch (error.code) {
			case 'APPROVAL_REQUEST_ALREADY_SUBMITTED':
				return m.provider_dashboard_submit_already();
			case 'INVALID_APPROVAL_REQUEST':
				return m.provider_dashboard_submit_invalid();
			default:
				return RETRY_MESSAGE;
		}
	}

	async function submit() {
		if (submitting) return;
		submitting = true;
		const result = await submitApprovalRequest();
		if (result.ok) {
			toast.success(m.provider_dashboard_submit_success(), {
				title: m.provider_dashboard_submit_success_title()
			});
			await onboarding.refresh();
		} else if (result.error.code === 'APPROVAL_REQUEST_INCOMPLETE') {
			// The server lists what is missing; show it with a way to each fix.
			blockers = result.error.blockers ?? [];
		} else {
			toast.error(submitErrorText(result.error), {
				title: m.provider_dashboard_submit_failed_title()
			});
		}
		submitting = false;
	}

	const firstName = $derived(hub?.firstName ?? null);
	const requestStatus = $derived(hub?.latestApprovalRequest?.status ?? null);
	const approved = $derived(hub?.approval != null);
	/** Everything submitting needs is in: the submit step is open. */
	const readyToSubmit = $derived(onboarding.statusOf('submit') === 'todo');
	const showCard = $derived(hub !== null && onboarding.active && !onboarding.hidden);
</script>

<svelte:head>
	<title>{m.provider_dashboard_page_title()}</title>
</svelte:head>

{#if loading}
	<div class="flex justify-center py-24">
		<span class="loading loading-spinner loading-lg text-primary"></span>
	</div>
{:else if hub === null}
	<p role="alert" class="text-sm font-medium text-error">{RETRY_MESSAGE}</p>
{:else}
	<div class="mx-auto max-w-4xl">
		<h1 class="text-2xl font-bold text-base-content lg:text-[28px]">
			{firstName
				? m.provider_dashboard_welcome_name({ name: firstName })
				: m.provider_dashboard_welcome()}
		</h1>
		<p class="mt-1.5 text-sm text-base-content-muted">
			{m.provider_dashboard_intro()}
		</p>

		<div class="mt-6">
			<WelcomeIntro role="service-provider" />
		</div>

		{#if showCard && hub}
			<div class="mt-7">
				<GettingStartedCard role="service-provider" state={hub} onhide={() => onboarding.hide()} />
			</div>
		{/if}

		<div class="mt-6">
			<MajordomoCard />
		</div>

		<div class="mt-6">
			<InviteNudge href={resolve('/service-provider/referrals')} role="service-provider" />
		</div>

		<!-- Submit lives in a quiet footer until the essentials are done. -->
		<div
			class="mt-6 flex flex-wrap items-center gap-4 rounded-lg border border-card-border
				bg-base-300 px-6 py-5"
		>
			<div class="min-w-40 flex-1">
				{#if approved}
					<div class="font-display text-base font-bold text-base-content">
						{m.provider_dashboard_approved_title()}
					</div>
					<p class="mt-0.5 text-sm text-base-content-muted">
						{m.provider_dashboard_approved_body()}
					</p>
				{:else if requestStatus === 'submitted'}
					<div class="font-display text-base font-bold text-base-content">
						{m.provider_dashboard_review_title()}
					</div>
					<p class="mt-0.5 text-sm text-base-content-muted">
						{m.provider_dashboard_review_body()}
					</p>
				{:else if requestStatus === 'rejected'}
					<div class="font-display text-base font-bold text-base-content">
						{m.provider_dashboard_rejected_title()}
					</div>
					<p class="mt-0.5 text-sm text-base-content-muted">
						{m.provider_dashboard_rejected_body()}
					</p>
				{:else}
					<div class="font-display text-base font-bold text-base-content">
						{m.provider_dashboard_ready_title()}
					</div>
					<p class="mt-0.5 text-sm text-base-content-muted">
						{readyToSubmit
							? m.provider_dashboard_ready_body_complete()
							: m.provider_dashboard_ready_body_incomplete()}
					</p>
				{/if}
			</div>
			{#if approved || requestStatus === 'submitted'}
				<a href={resolve('/service-provider/verification')} class="btn btn-outline btn-secondary">
					{approved ? m.provider_dashboard_identity_cta_view() : m.provider_dashboard_view_status()}
				</a>
			{:else}
				<button
					type="button"
					class="btn {readyToSubmit ? 'btn-primary' : 'btn-outline btn-secondary'}"
					disabled={submitting}
					onclick={submit}
				>
					{#if submitting}
						<span class="loading loading-spinner loading-sm"></span>
					{/if}
					{requestStatus === 'rejected'
						? m.provider_dashboard_resubmit()
						: m.provider_dashboard_submit()}
				</button>
			{/if}
		</div>

		<p class="mt-5 flex items-center gap-2 text-xs text-outline">
			<i class="las la-pen text-base" aria-hidden="true"></i>
			{m.provider_dashboard_footer()}
		</p>
	</div>
{/if}

<SubmitBlockersDialog
	open={blockers !== null}
	role="service-provider"
	blockers={blockers ?? []}
	onclose={() => (blockers = null)}
/>

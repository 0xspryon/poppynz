<script lang="ts">
	/** The getting-started checklist on an applicant's landing page (family:
	 * Find help; helper: Home): progress, the one next step with its link, and
	 * every step with its status. Shown until onboarding is complete; closing
	 * it only hides it here — the sidebar's Getting started entry reopens it.
	 * Presentational: the page passes the state and decides visibility. */
	import type { FamilyOnboardingState, OnboardingState } from '$lib/api/onboarding';
	import { formatDate, reviewDueDate } from '$lib/date';
	import type { ApplicantRole } from '$lib/onboarding.svelte';
	import { stepViews } from '$lib/onboarding-steps';
	import { m } from '$lib/paraglide/messages';

	interface Props {
		role: ApplicantRole;
		state: FamilyOnboardingState | OnboardingState;
		onhide: () => void;
	}

	let { role, state, onhide }: Props = $props();

	const journey = $derived(state.journey);
	const steps = $derived(stepViews(role, state));
	const next = $derived(steps.find((step) => step.key === journey.nextStep) ?? null);
	const submittedAt = $derived(
		state.latestApprovalRequest?.status === 'submitted'
			? state.latestApprovalRequest.submittedAt
			: null
	);
	/** Nothing left on the applicant: only our review stands in the way. */
	const waiting = $derived(next === null && !journey.complete);

	const statusLabel = {
		done: m.getting_started_status_done,
		in_review: m.getting_started_status_in_review,
		locked: m.getting_started_status_locked,
		todo: m.getting_started_status_todo
	} as const;
</script>

<section
	id="getting-started"
	class="scroll-mt-6 rounded-lg border border-card-border bg-base-100 p-5 shadow-card"
	aria-labelledby="getting-started-heading"
>
	<div class="flex items-start justify-between gap-3">
		<div>
			<h2 id="getting-started-heading" class="font-display text-lg font-bold text-base-content">
				{m.getting_started_title()}
			</h2>
			<p class="mt-0.5 text-xs font-semibold text-neutral">
				{m.getting_started_progress({ completed: journey.completed, total: journey.total })}
			</p>
		</div>
		<button
			type="button"
			class="btn btn-circle btn-ghost btn-sm"
			aria-label={m.getting_started_hide()}
			title={m.getting_started_hide()}
			onclick={onhide}
		>
			<i class="las la-times text-lg" aria-hidden="true"></i>
		</button>
	</div>

	<progress
		class="progress mt-3 h-2 w-full progress-primary"
		value={journey.completed}
		max={journey.total}
		aria-label={m.getting_started_progress({ completed: journey.completed, total: journey.total })}
	></progress>

	{#if next}
		<div
			class="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-primary/40 bg-base-200 p-4"
			data-testid="getting-started-next"
		>
			<div class="min-w-48 flex-1">
				<p class="text-sm font-semibold text-base-content">
					{m.getting_started_next({ step: next.title })}
				</p>
				<p class="mt-0.5 text-[12.5px] leading-snug text-base-content-muted">{next.detail}</p>
				<p class="mt-1.5 flex items-center gap-1.5 text-xs text-outline">
					<i class="las la-envelope text-sm" aria-hidden="true"></i>
					{m.getting_started_emailed()}
				</p>
			</div>
			<a href={next.href} class="btn shrink-0 btn-sm btn-primary">{next.cta}</a>
		</div>
	{:else if waiting}
		<div
			class="mt-4 flex items-start gap-3 rounded-lg border border-info-content bg-base-200 p-4"
			data-testid="getting-started-waiting"
		>
			<i class="las la-hourglass-half mt-0.5 text-xl text-info" aria-hidden="true"></i>
			<div>
				<p class="text-sm font-semibold text-base-content">{m.getting_started_waiting_title()}</p>
				<p class="mt-0.5 text-[12.5px] leading-snug text-base-content-muted">
					{submittedAt
						? m.getting_started_waiting_body({ date: formatDate(reviewDueDate(submittedAt)) })
						: m.getting_started_approval_in_review_undated()}
				</p>
			</div>
		</div>
	{/if}

	<ol class="mt-4 flex flex-col gap-2">
		{#each steps as step, index (step.key)}
			<li
				class="flex items-start gap-3 rounded-lg border border-card-border p-3
					{step.status === 'done' ? 'bg-base-200' : 'bg-base-100'}"
				data-step={step.key}
				data-status={step.status}
			>
				<span
					class="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold
						{step.status === 'done'
						? 'bg-success text-primary-content'
						: step.status === 'in_review'
							? 'bg-info-content text-info'
							: 'border-[1.5px] border-outline-variant text-base-content-muted'}"
					aria-hidden="true"
				>
					{#if step.status === 'done'}
						<i class="las la-check"></i>
					{:else if step.status === 'in_review'}
						<i class="las la-hourglass-half"></i>
					{:else if step.status === 'locked'}
						<i class="las la-lock"></i>
					{:else}
						{index + 1}
					{/if}
				</span>
				<span class="min-w-0 flex-1">
					<span
						class="block text-sm font-semibold
							{step.status === 'done' || step.status === 'locked'
							? 'text-base-content-muted'
							: 'text-base-content'}"
					>
						{step.title}
					</span>
					<span class="mt-0.5 block text-[12.5px] leading-snug text-base-content-muted">
						{step.detail}
					</span>
				</span>
				{#if step.status === 'todo'}
					<a href={step.href} class="btn shrink-0 self-center btn-outline btn-sm btn-secondary">
						{step.cta}
						<span class="sr-only">— {statusLabel.todo()}</span>
					</a>
				{:else}
					<span
						class="shrink-0 self-center text-xs font-semibold
							{step.status === 'done'
							? 'text-success'
							: step.status === 'in_review'
								? 'text-info'
								: 'text-outline'}"
					>
						{statusLabel[step.status]()}
					</span>
				{/if}
			</li>
		{/each}
	</ol>

	<p class="mt-4 flex items-center gap-1.5 text-xs text-outline">
		<i class="las la-bars text-sm" aria-hidden="true"></i>
		{m.getting_started_reopen_hint()}
	</p>
</section>

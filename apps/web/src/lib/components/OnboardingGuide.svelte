<script lang="ts" module>
	/** Step statuses last seen, so finishing a step is celebrated once, even
	 * as the guide re-mounts on each page. Kept per account: someone else
	 * signing in on this browser must not be cheered for the difference
	 * between their steps and the last person's. */
	let seen: { owner: string | null; statuses: Map<string, string> } | null = null;
</script>

<script lang="ts">
	/** Kay, 2026-12-11: onboarding should feel guided, not like "give me your
	 * information". On every getting-started page this shows where you are
	 * (Step 2 of 5 and a progress bar), why we ask and who sees it, Back and
	 * Continue, and a cheer when a step is done. The steps, their order and
	 * status come from the journey the API decides (see onboarding-steps). */
	import { page } from '$app/state';
	import { m } from '$lib/paraglide/messages';
	import { onboarding, type ApplicantRole, type JourneyStepKey } from '$lib/onboarding.svelte';
	import { stepViews } from '$lib/onboarding-steps';
	import { toast } from '$lib/toast.svelte';

	interface Props {
		role: ApplicantRole;
	}

	let { role }: Props = $props();

	const steps = $derived(onboarding.current ? stepViews(role, onboarding.current) : []);
	const pathOf = (href: string) => href.split('#')[0]!.split('?')[0]!;

	/** The step this page is for: the first unfinished one on it, else its first. */
	const here = $derived.by(() => {
		const onPage = steps.filter((step) => pathOf(step.href) === page.url.pathname);
		return onPage.find((step) => step.status !== 'done') ?? onPage[0] ?? null;
	});
	const index = $derived(here ? steps.findIndex((step) => step.key === here.key) : -1);
	/** Back and Continue skip steps that live on this same page. */
	const previous = $derived(
		index > 0
			? [...steps.slice(0, index)].reverse().find((step) => pathOf(step.href) !== page.url.pathname)
			: undefined
	);
	const next = $derived(
		index >= 0
			? steps.slice(index + 1).find((step) => pathOf(step.href) !== page.url.pathname)
			: undefined
	);
	const journey = $derived(onboarding.journey);
	const percent = $derived(
		journey && journey.total > 0 ? Math.round((journey.completed / journey.total) * 100) : 0
	);

	const WHY: Partial<Record<JourneyStepKey, () => string>> = {
		profile: m.onboarding_guide_why_profile,
		needs: m.onboarding_guide_why_needs,
		services: m.onboarding_guide_why_services,
		safety_verification: m.onboarding_guide_why_check,
		documents: m.onboarding_guide_why_documents,
		vetting: m.onboarding_guide_why_vetting,
		payouts: m.onboarding_guide_why_payouts,
		submit: m.onboarding_guide_why_submit,
		approval: m.onboarding_guide_why_approval
	};
	const WHO: Partial<Record<JourneyStepKey, () => string>> = {
		profile: m.onboarding_guide_who_profile,
		needs: m.onboarding_guide_who_needs,
		services: m.onboarding_guide_who_services,
		safety_verification: m.onboarding_guide_who_private,
		documents: m.onboarding_guide_who_private,
		vetting: m.onboarding_guide_who_private,
		payouts: m.onboarding_guide_who_payouts
	};

	// Cheer each step the moment it turns done (not the ones already done).
	$effect(() => {
		if (steps.length === 0) return;
		const now = new Map(steps.map((step) => [step.key as string, step.status as string]));
		const owner = onboarding.owner;
		if (seen && seen.owner === owner) {
			const before = seen.statuses;
			for (const step of steps) {
				if (step.status === 'done' && before.get(step.key) !== 'done' && before.has(step.key)) {
					toast.success(m.onboarding_guide_done_body(), {
						title: m.onboarding_guide_done_title({ step: step.title })
					});
				}
			}
		}
		seen = { owner, statuses: now };
	});
</script>

{#if onboarding.active && here && journey}
	<section
		class="mx-auto mb-5 max-w-3xl rounded-xl border border-card-border bg-base-100 p-4 lg:p-5"
		aria-label={m.onboarding_guide_label()}
		data-testid="onboarding-guide"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div class="text-[11px] font-semibold tracking-[0.1em] text-primary uppercase">
				{m.onboarding_guide_step({ n: index + 1, total: steps.length })}
			</div>
			<div class="text-xs text-base-content-muted">
				{m.onboarding_guide_progress({ done: journey.completed, total: journey.total })}
			</div>
		</div>
		<div
			class="mt-2 h-1.5 overflow-hidden rounded-full bg-base-300"
			role="progressbar"
			aria-valuemin="0"
			aria-valuemax="100"
			aria-valuenow={percent}
		>
			<div class="h-full rounded-full bg-primary transition-all" style:width="{percent}%"></div>
		</div>
		<h2 class="mt-3 font-display text-lg font-bold text-base-content">{here.title}</h2>
		{#if WHY[here.key]}
			<p class="mt-1 text-sm text-base-content">
				<span class="font-semibold">{m.onboarding_guide_why_label()}</span>
				{WHY[here.key]!()}
			</p>
		{/if}
		{#if WHO[here.key]}
			<p class="mt-1 text-xs text-base-content-muted">
				<i class="las la-lock" aria-hidden="true"></i>
				{WHO[here.key]!()}
			</p>
		{/if}
		<div class="mt-3 flex flex-wrap items-center gap-2">
			{#if previous}
				<a href={previous.href} class="btn btn-ghost btn-sm" data-testid="guide-back">
					<i class="las la-arrow-left" aria-hidden="true"></i>
					{m.onboarding_guide_back()}
				</a>
			{/if}
			{#if next}
				<a href={next.href} class="btn btn-primary btn-sm" data-testid="guide-next">
					{m.onboarding_guide_next({ step: next.title })}
					<i class="las la-arrow-right" aria-hidden="true"></i>
				</a>
			{/if}
			<span class="text-xs text-base-content-muted sm:ml-auto"
				>{m.onboarding_guide_save_anytime()}</span
			>
		</div>
	</section>
{/if}

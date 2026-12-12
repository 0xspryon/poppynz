<script lang="ts">
	import { formatPlace } from '$lib/location';
	import { complimentLabel } from '$lib/ratings';
	import { respiteClaimLabel } from '$lib/respite';
	/** Public provider profile as seen by a family (design 13f/13g). Location
	 * is approximate only — a shaded circle, never an exact pin or address.
	 * The Contact CTA opens the reach-out composer (design 16a); once a
	 * conversation exists it becomes a "Message" link into the thread.
	 * `?from=` carries the search querystring for the back link; `?d=` carries
	 * the distance computed by the originating search. */
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		createContract,
		getReplacementContext,
		type ReplacementContext
	} from '$lib/api/contracts';
	import { lookupConversation, type ConversationLookup } from '$lib/api/conversations';
	import { getProvider, type ProviderDetail } from '$lib/api/providers';
	import ReachoutComposerModal from '$lib/components/messages/ReachoutComposerModal.svelte';
	import ReplacementBanner from '$lib/components/replacement/ReplacementBanner.svelte';
	import { centsToCompactDollars, rateRangeLabel } from '$lib/money';
	import { withQuery } from '$lib/nav';
	import { m } from '$lib/paraglide/messages';
	import {
		readReplacementParams,
		rememberReplacement,
		startReplacementWithToast,
		writeReplacementParams
	} from '$lib/replacement';
	import { toast } from '$lib/toast.svelte';

	let provider = $state<ProviderDetail | null>(null);
	let loading = $state(true);
	let notFound = $state(false);
	let notApproved = $state(false);
	let loadError = $state(false);
	let composerOpen = $state(false);
	let conversation = $state<ConversationLookup>(null);
	let retryTick = $state(0);

	const userId = $derived(page.params.userId ?? '');
	const fromQs = $derived.by(() => {
		const raw = page.url.searchParams.get('from');
		if (!raw) return '';
		// Re-serialize through URLSearchParams so only a sane querystring survives.
		return new URLSearchParams(raw).toString();
	});
	const backHref = $derived(withQuery(resolve('/family/find'), fromQs));
	const distanceKm = $derived.by(() => {
		const raw = Number(page.url.searchParams.get('d'));
		return Number.isFinite(raw) && raw > 0 ? raw : null;
	});

	$effect(() => {
		void retryTick;
		const id = userId;
		if (!id) return;
		loading = true;
		notFound = false;
		notApproved = false;
		loadError = false;
		void getProvider(id).then((result) => {
			loading = false;
			if (result.ok) {
				provider = result.data;
			} else if (result.error.code === 'PROVIDER_NOT_FOUND') {
				notFound = true;
			} else if (result.error.code === 'FAMILY_NOT_APPROVED') {
				notApproved = true;
			} else {
				loadError = true;
			}
		});
	});

	// Whether a conversation with this provider already exists decides the CTA:
	// composer (none) vs a link into the existing thread.
	$effect(() => {
		const id = userId;
		if (!id) return;
		conversation = null;
		void lookupConversation(id).then((result) => {
			if (result.ok) conversation = result.data.conversation;
		});
	});

	// --- Find a replacement (Tier 3 step 1b): arrived from Find help's
	// replacement mode. The contract becomes a template once a conversation
	// with this helper is unlocked; until then the normal reach-out applies.
	const replacement = $derived(readReplacementParams(page.url.searchParams));
	let replacementContext = $state<ReplacementContext | null>(null);
	let startingReplacement = $state(false);

	$effect(() => {
		const wanted = replacement;
		replacementContext = null;
		if (!wanted) return;
		void getReplacementContext(wanted.contractId, wanted.sessionIds).then((result) => {
			if (result.ok && replacement === wanted) replacementContext = result.data.replacement;
		});
	});

	async function handleUseTemplate() {
		if (!replacement || startingReplacement) return;
		startingReplacement = true;
		await startReplacementWithToast(replacement, { userId, name: firstName }, () => {
			composerOpen = true;
		});
		startingReplacement = false;
	}

	function openConversation(conversationId: string) {
		const params = new URLSearchParams({ c: conversationId });
		if (replacement) {
			// Kept for when the helper accepts: the conversation offers the
			// template then (its card says so — the composer already toasted).
			rememberReplacement(userId, replacement);
			writeReplacementParams(params, replacement);
		}
		void goto(withQuery(resolve('/family/messages'), params.toString()));
	}

	let proposingTerms = $state(false);

	/** 16g: the second CTA once the conversation unlocks — an existing contract
	 * just navigates to it. */
	async function handleProposeTerms() {
		if (!conversation || proposingTerms) return;
		proposingTerms = true;
		const result = await createContract(conversation.id);
		proposingTerms = false;
		if (result.ok) {
			void goto(resolve('/family/contracts/[id]', { id: result.data.id }));
		} else if (result.error.code === 'CONTRACT_EXISTS') {
			void goto(resolve('/family/contracts/[id]', { id: result.error.contractId }));
		} else {
			toast.error(m.family_provider_contract_failed());
		}
	}

	const name = $derived(
		provider
			? (provider.displayName ??
					m.family_provider_in_city({
						city:
							formatPlace(provider.location.city, provider.location.stateProvince) ??
							provider.location.city
					}))
			: ''
	);
	/** The first name, or null for an anonymous profile. */
	const knownFirstName = $derived(provider?.displayName?.split(/\s+/)[0] ?? null);
	const firstName = $derived(knownFirstName ?? m.family_provider_this_helper());
	const initials = $derived(
		(provider?.displayName ?? '')
			.split(/\s+/)
			.filter(Boolean)
			.slice(0, 2)
			.map((part) => part.charAt(0).toUpperCase())
			.join('')
	);
	const rates = $derived(provider?.services.map((service) => service.hourlyRateCents) ?? []);
	const rateSummary = $derived(
		rates.length > 0
			? m.family_provider_rate_from({
					amount: m.money_per_hour({ amount: centsToCompactDollars(Math.min(...rates)) })
				})
			: ''
	);
</script>

<svelte:head>
	<title>
		{name ? m.family_provider_page_title({ name }) : m.family_provider_page_title_fallback()}
	</title>
</svelte:head>

<div class="mx-auto flex max-w-5xl flex-col gap-5 pb-24 lg:pb-0">
	<a
		href={backHref}
		class="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-primary"
	>
		<i class="las la-angle-left" aria-hidden="true"></i>
		{m.family_provider_back()}
	</a>

	{#if loading}
		<div class="flex flex-col gap-4 rounded-xl border border-card-border bg-base-100 p-6">
			<div class="flex items-center gap-5">
				<div class="skeleton size-[112px] shrink-0 rounded-full"></div>
				<div class="flex-1 space-y-3">
					<div class="skeleton h-6 w-1/2"></div>
					<div class="skeleton h-4 w-1/3"></div>
				</div>
			</div>
			<div class="skeleton h-4 w-full"></div>
			<div class="skeleton h-4 w-2/3"></div>
		</div>
	{:else if notApproved}
		<div
			class="flex flex-col items-center gap-3 rounded-xl border border-card-border bg-base-100 px-6 py-14 text-center"
		>
			<span class="flex size-14 items-center justify-center rounded-full bg-warning-content">
				<i class="las la-user-shield text-2xl text-warning" aria-hidden="true"></i>
			</span>
			<h1 class="font-display text-lg font-bold text-base-content">
				{m.family_provider_not_approved_title()}
			</h1>
			<p class="max-w-sm text-sm text-base-content-muted">
				{m.family_provider_not_approved_body()}
			</p>
			<a href={resolve('/family/approval')} class="btn btn-primary btn-sm">
				{m.family_provider_check_approval()}
			</a>
		</div>
	{:else if notFound}
		<div
			class="flex flex-col items-center gap-3 rounded-xl border border-card-border bg-base-100 px-6 py-14 text-center"
		>
			<span class="flex size-14 items-center justify-center rounded-full bg-base-400">
				<i class="las la-user-slash text-2xl text-neutral" aria-hidden="true"></i>
			</span>
			<h1 class="font-display text-lg font-bold text-base-content">
				{m.family_provider_not_found_title()}
			</h1>
			<p class="max-w-sm text-sm text-base-content-muted">
				{m.family_provider_not_found_body()}
			</p>
			<a href={backHref} class="btn btn-primary btn-sm">{m.family_provider_back()}</a>
		</div>
	{:else if loadError}
		<div
			class="flex flex-col items-center gap-3 rounded-xl border border-card-border bg-base-100 px-6 py-14 text-center"
		>
			<span class="flex size-14 items-center justify-center rounded-full bg-error-content">
				<i class="las la-exclamation-triangle text-2xl text-error" aria-hidden="true"></i>
			</span>
			<h1 class="font-display text-lg font-bold text-base-content">
				{m.family_provider_error_title()}
			</h1>
			<p class="max-w-sm text-sm text-base-content-muted">
				{m.family_provider_error_body()}
			</p>
			<button
				type="button"
				class="btn btn-primary btn-sm"
				onclick={() => (retryTick = retryTick + 1)}
			>
				<i class="las la-redo-alt" aria-hidden="true"></i>
				{m.family_provider_retry()}
			</button>
		</div>
	{:else if provider}
		{#if replacementContext}
			<ReplacementBanner context={replacementContext}>
				{#snippet actions()}
					{#if !conversation}
						<p class="text-[12px] leading-relaxed text-base-content-muted">
							{m.replacement_reach_out_hint({ name: firstName })}
						</p>
					{:else if conversation.status === 'pending'}
						<p class="text-[12px] leading-relaxed text-base-content-muted">
							{m.replacement_pending_hint({ name: firstName })}
						</p>
					{/if}
				{/snippet}
			</ReplacementBanner>
		{/if}
		<!-- Header card -->
		<div class="rounded-xl border border-card-border bg-base-100 p-6">
			<div
				class="flex flex-col items-center gap-5 text-center lg:flex-row lg:items-start lg:text-left"
			>
				{#if provider.image}
					<img
						src={provider.image}
						alt=""
						class="size-[112px] shrink-0 rounded-full object-cover"
					/>
				{:else}
					<span
						class="flex size-[112px] shrink-0 items-center justify-center rounded-full bg-base-500
							text-3xl font-bold text-secondary"
					>
						{#if initials}
							{initials}
						{:else}
							<i class="las la-user text-5xl" aria-hidden="true"></i>
						{/if}
					</span>
				{/if}

				<div class="min-w-0 flex-1">
					<h1 class="font-display text-3xl font-bold text-base-content">{name}</h1>
					<div class="mt-2 flex flex-wrap items-center justify-center gap-2 lg:justify-start">
						{#if provider.majordomo}
							<span
								class="inline-flex items-center gap-1 rounded-pill bg-secondary px-2.5 py-1 text-xs
									font-bold text-secondary-content"
								title={m.family_provider_majordomo_hint()}
								data-testid="majordomo-badge"
							>
								<i class="las la-crown" aria-hidden="true"></i>
								{m.family_provider_majordomo_badge()}
							</span>
						{/if}
						<span
							class="inline-flex items-center gap-1 rounded-pill bg-success-content px-2.5 py-1
								text-xs font-bold text-success"
						>
							<i class="las la-user-shield" aria-hidden="true"></i>
							{m.family_provider_vetted_badge()}
						</span>
						{#if provider.vetting?.vulnerableSectorCheck}
							<span
								class="inline-flex items-center gap-1 rounded-pill bg-accent/15 px-2.5 py-1
									text-xs font-bold text-[#a5106f]"
								title={m.family_provider_vsc_badge_hint()}
								data-testid="vsc-badge"
							>
								<i class="las la-shield-alt" aria-hidden="true"></i>
								{m.family_provider_vsc_badge()}
							</span>
						{/if}
						<span class="inline-flex items-center gap-1 text-sm text-base-content-muted">
							<i class="las la-map-marker" aria-hidden="true"></i>
							{formatPlace(provider.location.city, provider.location.stateProvince)}
						</span>
						{#if distanceKm != null}
							<span class="rounded-pill bg-base-500 px-2.5 py-1 text-xs font-semibold text-info">
								{m.family_provider_distance({ km: distanceKm })}
							</span>
						{/if}
					</div>
					<!-- Rating (like Uber Eats: shown from 10 ratings), top compliments and
					     lifetime hugs. -->
					<div
						class="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm lg:justify-start"
						data-testid="provider-standing"
					>
						{#if provider.rating?.percentUp != null}
							<span class="font-bold text-base-content">
								{m.family_provider_rating({ percent: provider.rating.percentUp })}
							</span>
							<span class="text-base-content-muted">
								{m.family_provider_rating_count({ count: provider.rating.count })}
							</span>
						{:else if provider.rating}
							<span class="text-base-content-muted">
								{m.family_provider_rating_new({ min: 10 })}
							</span>
						{/if}
						{#if provider.lifetimeHugs}
							<span
								class="inline-flex items-center gap-1 text-[#a5106f]"
								title={m.family_provider_hugs_hint()}
							>
								<i class="las la-heart" aria-hidden="true"></i>
								{m.family_provider_hugs({ hugs: provider.lifetimeHugs.toLocaleString() })}
							</span>
						{/if}
					</div>
					{#if provider.rating?.compliments?.length}
						<div class="mt-2 flex flex-wrap justify-center gap-1.5 lg:justify-start">
							{#each provider.rating.compliments as compliment (compliment.key)}
								<span class="badge badge-outline badge-sm">
									{complimentLabel(compliment.key)} · {compliment.count}
								</span>
							{/each}
						</div>
					{/if}
				</div>

				<div class="hidden shrink-0 flex-col items-end gap-2 lg:flex">
					{#if rateSummary}
						<div class="font-display text-2xl font-bold text-secondary">{rateSummary}</div>
					{/if}
					{#if conversation}
						<a
							href={withQuery(
								resolve('/family/messages'),
								`c=${encodeURIComponent(conversation.id)}`
							)}
							class="btn btn-primary"
						>
							{m.family_provider_message({ name: firstName })}
						</a>
						{#if conversation.status === 'pending'}
							<span
								class="rounded-pill bg-warning-content px-2.5 py-1 text-[11px] font-bold text-warning"
							>
								{conversation.awaitingMyResponse
									? m.family_provider_awaiting_you()
									: m.family_provider_awaiting_response()}
							</span>
						{:else if conversation.status === 'active' && replacement}
							<!-- Find a replacement: the template replaces "Propose terms". -->
							<button
								type="button"
								class="btn btn-secondary"
								disabled={startingReplacement}
								onclick={() => void handleUseTemplate()}
								data-testid="use-template"
							>
								{#if startingReplacement}
									<span class="loading loading-xs loading-spinner"></span>
								{:else}
									<i class="las la-copy" aria-hidden="true"></i>
								{/if}
								{m.replacement_use_template()}
							</button>
						{:else if conversation.status === 'active'}
							<button
								type="button"
								class="btn btn-outline"
								disabled={proposingTerms}
								onclick={handleProposeTerms}
							>
								{#if proposingTerms}<span class="loading loading-xs loading-spinner"></span>{/if}
								{m.family_provider_propose_terms()}
							</button>
						{/if}
					{:else}
						<button type="button" class="btn btn-primary" onclick={() => (composerOpen = true)}>
							{m.family_provider_contact({ name: firstName })}
						</button>
					{/if}
				</div>
			</div>
		</div>

		<div class="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_320px]">
			<div class="flex flex-col gap-5">
				{#if provider.shortBio}
					<section class="rounded-xl border border-card-border bg-base-100 p-6">
						<h2 class="mb-3 text-[10px] font-semibold tracking-[0.1em] text-neutral uppercase">
							{m.family_provider_about({ name: firstName })}
						</h2>
						<p class="text-sm leading-relaxed whitespace-pre-line text-base-content">
							{provider.shortBio}
						</p>
					</section>
				{/if}

				<section class="rounded-xl border border-card-border bg-base-100 p-6">
					<h2 class="mb-3 text-[10px] font-semibold tracking-[0.1em] text-neutral uppercase">
						{m.family_provider_services_rates()}
					</h2>
					<ul class="flex flex-col gap-2.5">
						{#each provider.services as service (service.id)}
							<li class="flex items-start justify-between gap-4 rounded-lg bg-base-200 p-4">
								<div class="min-w-0">
									<div class="text-sm font-bold text-base-content">{service.name}</div>
									{#if service.serviceType === 'respite'}
										<!-- What Poppynz verified, apart from what the helper says. -->
										{#if provider.respiteVerifiedClaims.length > 0}
											<ul
												class="mt-1 flex flex-col gap-0.5 text-[13px] font-semibold text-success"
												data-testid="respite-verified"
											>
												{#each provider.respiteVerifiedClaims as claim (claim)}
													<li>
														<i class="las la-check-circle" aria-hidden="true"></i>
														{respiteClaimLabel(claim)}
													</li>
												{/each}
											</ul>
										{/if}
										{#if service.description}
											<div class="mt-1.5 text-[11px] font-semibold text-outline">
												{m.respite_self_reported_label()}
											</div>
										{/if}
									{/if}
									{#if service.description}
										<p class="mt-0.5 text-[13px] leading-relaxed text-base-content-muted">
											{service.description}
										</p>
									{/if}
								</div>
								<div class="shrink-0 font-display text-[15px] font-bold text-secondary">
									{rateRangeLabel(service.hourlyRateCents, service.hourlyRateCents)}
								</div>
							</li>
						{/each}
					</ul>
				</section>
			</div>

			<div class="flex flex-col gap-5">
				<section class="rounded-xl border border-card-border bg-base-100 p-6">
					<h2 class="mb-3 text-[10px] font-semibold tracking-[0.1em] text-neutral uppercase">
						{m.family_provider_location()}
					</h2>
					<!-- Approximate area only — never an exact pin or street address. -->
					<div
						class="relative flex h-40 items-center justify-center overflow-hidden rounded-lg
							bg-base-300"
						role="img"
						aria-label={m.family_provider_area_aria({
							city:
								formatPlace(provider.location.city, provider.location.stateProvince) ??
								provider.location.city
						})}
					>
						<span class="absolute size-24 rounded-full bg-primary/20"></span>
						<span class="absolute size-12 rounded-full bg-primary/25"></span>
						<span
							class="relative z-10 rounded-pill bg-base-100 px-2.5 py-1 text-[11px] font-semibold text-neutral"
						>
							{m.family_provider_approximate_area()}
						</span>
					</div>
					<p class="mt-3 text-[13px] leading-relaxed text-base-content-muted">
						{knownFirstName
							? m.family_provider_works_around_before({ name: knownFirstName })
							: m.family_provider_works_around_before_anon()}
						<strong class="text-base-content">
							{formatPlace(provider.location.city, provider.location.stateProvince)}</strong
						>{m.family_provider_works_around_after()}
					</p>
				</section>

				<section class="rounded-xl bg-success-content p-5">
					<h2 class="mb-2 flex items-center gap-1.5 text-sm font-bold text-success">
						<i class="las la-user-shield" aria-hidden="true"></i>
						{m.family_provider_vetted_title()}
					</h2>
					<p class="text-[13px] leading-relaxed text-success">
						{knownFirstName
							? m.family_provider_vetted_body({ name: knownFirstName })
							: m.family_provider_vetted_body_anon()}
					</p>
					{#if provider.vetting}
						<ul class="mt-3 space-y-1.5 text-[13px] font-semibold text-success">
							<li class="flex items-center gap-1.5">
								<i class="las la-check-circle" aria-hidden="true"></i>
								{m.family_provider_vetting_safety()}
							</li>
							{#if provider.majordomo}
								<li class="flex items-start gap-1.5" data-testid="majordomo-what">
									<i class="las la-crown mt-0.5" aria-hidden="true"></i>
									{m.family_provider_majordomo_what()}
								</li>
							{/if}
							{#if provider.vetting.vulnerableSectorCheck}
								<li class="flex items-center gap-1.5">
									<i class="las la-shield-alt" aria-hidden="true"></i>
									{m.family_provider_vetting_vsc()}
								</li>
							{/if}
							{#if provider.vetting.interviewedByPoppynz}
								<li class="flex items-center gap-1.5">
									<i class="las la-video" aria-hidden="true"></i>
									{m.family_provider_vetting_interviewed()}
								</li>
							{/if}
							{#if provider.vetting.vouchCount > 0}
								<li class="flex items-center gap-1.5">
									<i class="las la-user-friends" aria-hidden="true"></i>
									{m.family_provider_vetting_vouches({ count: provider.vetting.vouchCount })}
								</li>
							{/if}
						</ul>
					{/if}
				</section>
			</div>
		</div>

		<!-- Sticky mobile CTA bar -->
		<div
			class="fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-1.5 border-t
				border-card-border bg-base-100 p-3 shadow-[0_-4px_16px_rgba(26,51,117,0.08)] lg:hidden"
		>
			{#if conversation}
				{#if conversation.status === 'pending'}
					<span
						class="rounded-pill bg-warning-content px-2.5 py-0.5 text-[11px] font-bold text-warning"
					>
						{conversation.awaitingMyResponse
							? m.family_provider_awaiting_you()
							: m.family_provider_awaiting_response()}
					</span>
				{/if}
				<div class="flex w-full gap-2">
					<a
						href={withQuery(
							resolve('/family/messages'),
							`c=${encodeURIComponent(conversation.id)}`
						)}
						class="btn flex-1 btn-primary"
					>
						{m.family_provider_message({ name: firstName })}
					</a>
					{#if conversation.status === 'active' && replacement}
						<button
							type="button"
							class="btn flex-1 btn-secondary"
							disabled={startingReplacement}
							onclick={() => void handleUseTemplate()}
						>
							{m.replacement_use_template()}
						</button>
					{:else if conversation.status === 'active'}
						<button
							type="button"
							class="btn flex-1 btn-outline"
							disabled={proposingTerms}
							onclick={handleProposeTerms}
						>
							{m.family_provider_propose_terms()}
						</button>
					{/if}
				</div>
			{:else}
				<button type="button" class="btn w-full btn-primary" onclick={() => (composerOpen = true)}>
					{m.family_provider_contact({ name: firstName })}
				</button>
			{/if}
		</div>

		<ReachoutComposerModal
			open={composerOpen}
			onclose={() => (composerOpen = false)}
			recipient={{ userId, name }}
			services={provider.services.map((service) => ({ id: service.id, name: service.name }))}
			senderRole="family"
			onconversation={openConversation}
		/>
	{/if}
</div>

<script lang="ts">
	/** Admin onboarding (`onboarding: list | contact`): every family and helper
	 * with where they are in getting started, the dates they reached each
	 * milestone and the lead times between them, the reminder mails they had,
	 * and reaching out (a reminder mail now, or a call or text logged by hand).
	 * Errors and confirmations are toasts. */
	import {
		listAdminOnboarding,
		listOnboardingOutreach,
		logOnboardingContact,
		sendOnboardingReminder,
		type AdminOnboardingData,
		type ContactMethod,
		type LeadTimes,
		type OnboardingApplicant,
		type OutreachEntry
	} from '$lib/api/admin-onboarding';
	import {
		adminOnboardingErrorMessage,
		approvedButOwes,
		canRemind,
		contactMethodLabel,
		daysBetween,
		formatDays,
		stageKind,
		stageText,
		stepLabel,
		type StageFilter
	} from '$lib/admin-onboarding';
	import { formatDate, formatDateTime } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import { toast } from '$lib/toast.svelte';

	let data = $state<AdminOnboardingData | null>(null);
	let loading = $state(true);
	/** The first load failed: nothing to show but a way to try again. */
	let failed = $state(false);
	let busy = $state(false);

	let role = $state<'all' | 'family' | 'service-provider'>('all');
	let stage = $state<StageFilter>('all');
	let search = $state('');
	let period = $state<'allTime' | 'last30Days'>('allTime');

	/** The person a modal is open for. */
	let reminding = $state<OnboardingApplicant | null>(null);
	let contacting = $state<OnboardingApplicant | null>(null);
	let contactMethod = $state<ContactMethod>('phone');
	let contactNote = $state('');
	let history = $state<{ applicant: OnboardingApplicant; entries: Array<OutreachEntry> | null } | null>(
		null
	);

	async function load() {
		const result = await listAdminOnboarding();
		loading = false;
		if (result.ok) {
			data = result.data;
			failed = false;
		} else {
			// A failed refresh keeps the list already on screen.
			failed = data === null;
			toast.error(adminOnboardingErrorMessage(result.error));
		}
	}

	async function retry() {
		loading = true;
		await load();
	}

	$effect(() => {
		void load();
	});

	const shown = $derived.by(() => {
		if (!data) return [];
		const query = search.trim().toLowerCase();
		return data.applicants.filter(
			(applicant) =>
				(role === 'all' || applicant.role === role) &&
				(stage === 'all' || stageKind(applicant) === stage) &&
				(query === '' ||
					applicant.name.toLowerCase().includes(query) ||
					applicant.email.toLowerCase().includes(query))
		);
	});

	// The reminder is the new-applicant mail: not for someone already approved.
	async function confirmReminder() {
		if (!reminding || busy) return;
		busy = true;
		const result = await sendOnboardingReminder(reminding.userId);
		busy = false;
		const name = reminding.name;
		reminding = null;
		if (result.ok) {
			toast.success(m.admin_onboarding_reminder_sent({ name }));
			await load();
		} else {
			toast.error(adminOnboardingErrorMessage(result.error));
		}
	}

	async function saveContact(event: SubmitEvent) {
		event.preventDefault();
		if (!contacting || busy) return;
		busy = true;
		const result = await logOnboardingContact(contacting.userId, {
			method: contactMethod,
			note: contactNote.trim() === '' ? null : contactNote.trim()
		});
		busy = false;
		if (result.ok) {
			toast.success(m.admin_onboarding_contact_logged());
			contacting = null;
			contactNote = '';
			await load();
		} else {
			toast.error(adminOnboardingErrorMessage(result.error));
		}
	}

	async function openHistory(applicant: OnboardingApplicant) {
		history = { applicant, entries: null };
		const result = await listOnboardingOutreach(applicant.userId);
		if (history?.applicant.userId !== applicant.userId) return;
		if (result.ok) {
			history = { applicant, entries: result.data.outreach };
		} else {
			history = null;
			toast.error(adminOnboardingErrorMessage(result.error));
		}
	}

	const legLabel = (key: string) => {
		switch (key) {
			case 'signedUpToSubmitted':
				return m.admin_onboarding_leg_signup_submit();
			case 'submittedToApproved':
				return m.admin_onboarding_leg_submit_approve();
			case 'signedUpToApproved':
				return m.admin_onboarding_leg_signup_approve();
			default:
				return m.admin_onboarding_leg_approve_care();
		}
	};

	const funnel = (times: LeadTimes) => [
		{ label: m.admin_onboarding_milestone_signed_up(), count: times.reached.signedUp },
		{ label: m.admin_onboarding_milestone_submitted(), count: times.reached.submitted },
		{ label: m.admin_onboarding_milestone_approved(), count: times.reached.approved },
		{ label: m.admin_onboarding_milestone_first_care(), count: times.reached.firstCare }
	];

	const stepDot: Record<string, string> = {
		done: 'bg-success',
		in_review: 'bg-warning',
		todo: 'bg-primary',
		locked: 'bg-base-300'
	};

	const stageFilters: Array<StageFilter> = ['all', 'their_move', 'our_move', 'done', 'no_profile'];
	const stageFilterLabel = (filter: StageFilter) => {
		switch (filter) {
			case 'all':
				return m.admin_onboarding_filter_all_stages();
			case 'their_move':
				return m.admin_onboarding_filter_their_move();
			case 'our_move':
				return m.admin_onboarding_stage_our_move();
			case 'done':
				return m.admin_onboarding_stage_done();
			case 'no_profile':
				return m.admin_onboarding_stage_no_profile();
		}
	};
</script>

<div class="mb-6">
	<h1 class="mb-1 font-display text-2xl font-bold text-base-content lg:text-3xl">
		{m.admin_onboarding_heading()}
	</h1>
	<p class="text-sm text-base-content-muted">{m.admin_onboarding_intro()}</p>
</div>

{#if loading}
	<div class="flex justify-center py-16">
		<span class="loading loading-lg loading-spinner text-primary"></span>
	</div>
{:else if failed}
	<div
		class="rounded-xl border border-card-border bg-base-100 p-10 text-center"
		data-testid="onboarding-load-failed"
	>
		<p class="text-sm text-base-content-muted">{m.admin_onboarding_load_failed()}</p>
		<button type="button" class="btn btn-primary btn-sm mt-4" onclick={() => void retry()}>
			{m.common_retry()}
		</button>
	</div>
{:else if data}
	<section class="mb-6" data-testid="lead-times">
		<div class="mb-2.5 flex flex-wrap items-center justify-between gap-2">
			<h2 class="text-[15px] font-bold text-base-content">{m.admin_onboarding_lead_times()}</h2>
			<div role="tablist" class="tabs-box tabs tabs-sm w-fit">
				<button
					type="button"
					role="tab"
					class="tab {period === 'allTime' ? 'tab-active' : ''}"
					aria-selected={period === 'allTime'}
					onclick={() => (period = 'allTime')}>{m.admin_onboarding_period_all()}</button
				>
				<button
					type="button"
					role="tab"
					class="tab {period === 'last30Days' ? 'tab-active' : ''}"
					aria-selected={period === 'last30Days'}
					onclick={() => (period = 'last30Days')}>{m.admin_onboarding_period_30()}</button
				>
			</div>
		</div>
		<div class="grid gap-3 md:grid-cols-2">
			{#each [{ label: m.admin_onboarding_families(), times: data.leadTimes.family[period] }, { label: m.admin_onboarding_helpers(), times: data.leadTimes.serviceProvider[period] }] as group (group.label)}
				<div class="rounded-xl border border-card-border bg-base-100 p-4">
					<div class="mb-2 font-semibold text-base-content">{group.label}</div>
					<dl class="grid grid-cols-2 gap-x-4 gap-y-2">
						{#each group.times.legs as leg (leg.key)}
							<div>
								<dt class="text-[11.5px] text-outline">{legLabel(leg.key)}</dt>
								<dd class="text-lg font-bold text-base-content">
									{formatDays(leg.medianDays)}
									<span class="text-[11px] font-normal text-outline"
										>{m.admin_onboarding_based_on({ count: leg.count })}</span
									>
								</dd>
							</div>
						{/each}
					</dl>
					<p class="mt-3 text-[12px] text-base-content-muted">
						{funnel(group.times)
							.map((step) => `${step.label} ${step.count}`)
							.join(' → ')}
					</p>
				</div>
			{/each}
		</div>
		<p class="mt-2 text-[11.5px] text-outline">{m.admin_onboarding_lead_times_help()}</p>
	</section>

	<div class="mb-3 flex flex-wrap items-center gap-2">
		<div role="tablist" class="tabs-box tabs tabs-sm w-fit">
			{#each [{ key: 'all', label: m.admin_onboarding_filter_everyone() }, { key: 'family', label: m.admin_onboarding_families() }, { key: 'service-provider', label: m.admin_onboarding_helpers() }] as tab (tab.key)}
				<button
					type="button"
					role="tab"
					class="tab {role === tab.key ? 'tab-active' : ''}"
					aria-selected={role === tab.key}
					onclick={() => (role = tab.key as typeof role)}>{tab.label}</button
				>
			{/each}
		</div>
		<select class="select select-sm w-auto" bind:value={stage} aria-label={m.admin_onboarding_filter_stage()}>
			{#each stageFilters as filter (filter)}
				<option value={filter}>{stageFilterLabel(filter)}</option>
			{/each}
		</select>
		<label class="input input-sm w-full sm:w-64">
			<i class="las la-search text-outline" aria-hidden="true"></i>
			<input type="search" placeholder={m.admin_onboarding_search()} bind:value={search} />
		</label>
		<span class="text-[12px] text-outline">{m.admin_onboarding_count({ count: shown.length })}</span>
	</div>

	{#if shown.length === 0}
		<div class="rounded-xl border border-card-border bg-base-100 p-10 text-center">
			<p class="text-sm text-base-content-muted">{m.admin_onboarding_empty()}</p>
		</div>
	{:else}
		<ul class="flex flex-col gap-2" data-testid="onboarding-applicants">
			{#each shown as applicant (applicant.userId)}
				<li
					class="flex flex-wrap items-start gap-x-5 gap-y-2 rounded-xl border border-card-border bg-base-100 px-4 py-3"
					data-testid="onboarding-applicant"
				>
					<div class="min-w-56 flex-1">
						<p class="font-semibold text-base-content">
							{applicant.name}
							<span class="badge badge-ghost badge-sm ml-1"
								>{applicant.role === 'family'
									? m.admin_onboarding_family()
									: m.admin_onboarding_helper()}</span
							>
							{#if applicant.banned}<span class="badge badge-error badge-sm ml-1"
									>{m.admin_onboarding_banned()}</span
								>{/if}
						</p>
						<p class="text-[12.5px] text-base-content-muted">
							{applicant.email}{#if applicant.phoneNumber}
								· {applicant.phoneNumber}{/if}
						</p>
						<p class="mt-1 text-[13px] font-medium text-base-content">
							{stageText(applicant)}
							{#if applicant.stage}
								<span class="font-normal text-outline"
									>· {m.admin_onboarding_steps_done({
										done: applicant.stage.completed,
										total: applicant.stage.total
									})}</span
								>
							{/if}
						</p>
						{#if applicant.stage}
							<div class="mt-1 flex gap-1" aria-hidden="true">
								{#each applicant.stage.steps as step (step.key)}
									<span
										class="h-1.5 w-6 rounded-full {stepDot[step.status]}"
										title={`${stepLabel(step.key)}: ${step.status}`}
									></span>
								{/each}
							</div>
						{/if}
					</div>

					<dl class="grid min-w-64 grid-cols-2 gap-x-4 gap-y-0.5 text-[12px]">
						<dt class="text-outline">{m.admin_onboarding_milestone_signed_up()}</dt>
						<dd class="text-base-content">
							{formatDate(applicant.dates.signedUp)}
							<span class="text-outline"
								>({m.admin_onboarding_days_ago({
									days: daysBetween(applicant.dates.signedUp, new Date())
								})})</span
							>
						</dd>
						<dt class="text-outline">{m.admin_onboarding_milestone_submitted()}</dt>
						<dd class="text-base-content">
							{applicant.dates.submitted ? formatDate(applicant.dates.submitted) : '—'}
						</dd>
						<dt class="text-outline">{m.admin_onboarding_milestone_approved()}</dt>
						<dd class="text-base-content">
							{#if applicant.dates.approved}
								{formatDate(applicant.dates.approved)}
								<span class="text-outline"
									>({m.admin_onboarding_after_days({
										days: daysBetween(applicant.dates.signedUp, applicant.dates.approved)
									})})</span
								>
								{#if applicant.dates.revoked}
									<span class="text-error" data-testid="approval-revoked"
										>· {m.admin_onboarding_revoked_on({
											date: formatDate(applicant.dates.revoked)
										})}</span
									>
								{/if}
							{:else}—{/if}
						</dd>
						<dt class="text-outline">{m.admin_onboarding_milestone_first_care()}</dt>
						<dd class="text-base-content">
							{applicant.dates.firstCare ? formatDate(applicant.dates.firstCare) : '—'}
						</dd>
						<dt class="text-outline">{m.admin_onboarding_last_active()}</dt>
						<dd class="text-base-content">
							{applicant.dates.lastActive ? formatDate(applicant.dates.lastActive) : '—'}
						</dd>
					</dl>

					<div class="flex min-w-48 flex-col gap-1 text-[12px]">
						<p class="text-base-content-muted">
							{m.admin_onboarding_reminders_sent({ count: applicant.reminders.sent })}
							{#if applicant.reminders.unsubscribed}<span class="badge badge-warning badge-xs ml-1"
									>{m.admin_onboarding_unsubscribed()}</span
								>{/if}
							{#if applicant.reminders.bounced}<span class="badge badge-error badge-xs ml-1"
									>{m.admin_onboarding_bounced()}</span
								>{/if}
						</p>
						<p class="text-base-content-muted">
							{#if applicant.outreach.last}
								<button
									type="button"
									class="link link-hover"
									onclick={() => void openHistory(applicant)}
									>{m.admin_onboarding_last_contact({
										when: formatDate(applicant.outreach.last),
										count: applicant.outreach.count
									})}</button
								>
							{:else}
								{m.admin_onboarding_never_contacted()}
							{/if}
						</p>
						<div class="mt-1 flex gap-1.5">
							<button
								type="button"
								class="btn btn-outline btn-xs"
								disabled={busy || !canRemind(applicant)}
								title={canRemind(applicant) ? '' : m.admin_onboarding_cannot_remind()}
								data-testid="send-reminder"
								onclick={() => (reminding = applicant)}
							>
								<i class="las la-envelope" aria-hidden="true"></i>{m.admin_onboarding_send_reminder()}
							</button>
							<button
								type="button"
								class="btn btn-outline btn-xs"
								disabled={busy}
								data-testid="log-contact"
								onclick={() => {
									contacting = applicant;
									contactMethod = 'phone';
									contactNote = '';
								}}
							>
								<i class="las la-phone" aria-hidden="true"></i>{m.admin_onboarding_log_contact()}
							</button>
						</div>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
{/if}

{#if reminding}
	<dialog class="modal modal-open" aria-labelledby="onboarding-remind-title">
		<div class="modal-box">
			<h2 id="onboarding-remind-title" class="text-lg font-bold text-base-content">
				{m.admin_onboarding_remind_title({ name: reminding.name })}
			</h2>
			<p class="mt-2 text-sm text-base-content-muted">
				{m.admin_onboarding_remind_body({ step: stageText(reminding), email: reminding.email })}
			</p>
			<div class="modal-action">
				<button type="button" class="btn btn-ghost" disabled={busy} onclick={() => (reminding = null)}>
					{m.common_cancel()}
				</button>
				<button type="button" class="btn btn-primary" disabled={busy} onclick={() => void confirmReminder()}>
					{#if busy}<span class="loading loading-spinner loading-xs"></span>{/if}
					{m.admin_onboarding_send_reminder()}
				</button>
			</div>
		</div>
		<button type="button" class="modal-backdrop" aria-label={m.common_close()} onclick={() => (reminding = null)}></button>
	</dialog>
{/if}

{#if contacting}
	<dialog class="modal modal-open" aria-labelledby="onboarding-contact-title">
		<form class="modal-box" onsubmit={saveContact}>
			<h2 id="onboarding-contact-title" class="text-lg font-bold text-base-content">
				{m.admin_onboarding_contact_title({ name: contacting.name })}
			</h2>
			<label class="mt-3 block text-sm font-medium text-base-content" for="onboarding-contact-method"
				>{m.admin_onboarding_contact_how()}</label
			>
			<select id="onboarding-contact-method" class="select mt-1 w-full" bind:value={contactMethod}>
				{#each ['phone', 'text', 'email', 'other'] as method (method)}
					<option value={method}>{contactMethodLabel(method as ContactMethod)}</option>
				{/each}
			</select>
			<textarea
				class="textarea mt-3 w-full"
				rows="3"
				maxlength="2000"
				placeholder={m.admin_onboarding_contact_note()}
				bind:value={contactNote}
			></textarea>
			<div class="modal-action">
				<button type="button" class="btn btn-ghost" disabled={busy} onclick={() => (contacting = null)}>
					{m.common_cancel()}
				</button>
				<button type="submit" class="btn btn-primary" disabled={busy}>
					{#if busy}<span class="loading loading-spinner loading-xs"></span>{/if}
					{m.admin_onboarding_contact_save()}
				</button>
			</div>
		</form>
		<button type="button" class="modal-backdrop" aria-label={m.common_close()} onclick={() => (contacting = null)}></button>
	</dialog>
{/if}

{#if history}
	<dialog class="modal modal-open" aria-labelledby="onboarding-history-title">
		<div class="modal-box">
			<h2 id="onboarding-history-title" class="text-lg font-bold text-base-content">
				{m.admin_onboarding_history_title({ name: history.applicant.name })}
			</h2>
			{#if history.entries === null}
				<div class="flex justify-center py-6">
					<span class="loading loading-spinner text-primary"></span>
				</div>
			{:else}
				<ul class="mt-3 flex flex-col gap-2">
					{#each history.entries as entry (entry.id)}
						<li class="rounded-lg border border-card-border px-3 py-2 text-sm">
							<p class="font-medium text-base-content">
								{entry.kind === 'reminder_email'
									? m.admin_onboarding_history_reminder()
									: contactMethodLabel(entry.method)}
								<span class="font-normal text-outline"
									>· {formatDateTime(entry.createdAt)}{#if entry.adminName}
										· {entry.adminName}{/if}</span
								>
							</p>
							{#if entry.note}<p class="text-base-content-muted">{entry.note}</p>{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<div class="modal-action">
				<button type="button" class="btn" onclick={() => (history = null)}>{m.common_close()}</button>
			</div>
		</div>
		<button type="button" class="modal-backdrop" aria-label={m.common_close()} onclick={() => (history = null)}></button>
	</dialog>
{/if}

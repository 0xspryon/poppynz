<script lang="ts">
	/**
	 * One family's or helper's page in the admin Users area
	 * (/admin/users/[id]): what the Onboarding page shows about them (stage,
	 * milestone dates, reminders, contact history) and their Eight Arms Club
	 * (hugs balance, history, reward requests), with the actions those two
	 * admin pages offer, for this one person: send the getting-started
	 * reminder, log a contact, adjust hugs, fulfil or cancel a reward request.
	 *
	 * The two halves load separately, since they need different permissions
	 * (`onboarding: list | contact`, `points: manage`); one failing or being
	 * refused never hides the other. Admins and accountants have neither, so
	 * the Users page links here only for families and helpers. Errors and
	 * confirmations are toasts.
	 */
	import { resolve } from '$app/paths';
	import {
		getOnboardingApplicant,
		logOnboardingContact,
		sendOnboardingReminder,
		type ContactMethod
	} from '$lib/api/admin-onboarding';
	import { adjustPoints, getMemberPoints, resolvePointsRedemption } from '$lib/api/points';
	import {
		adminOnboardingErrorMessage,
		contactMethodLabel,
		canRemind,
		stageKind,
		stageText
	} from '$lib/admin-onboarding';
	import ConfirmDialog from '$lib/components/admin/ConfirmDialog.svelte';
	import { formatDate, formatDateTime } from '$lib/date';
	import { m } from '$lib/paraglide/messages';
	import {
		adjustmentProblem,
		entryLabel,
		formatPoints,
		pointsErrorMessage,
		redemptionStatusLabel,
		rewardLabel,
		signedPoints
	} from '$lib/points';
	import { toast } from '$lib/toast.svelte';

	interface Props {
		userId: string;
	}

	let { userId }: Props = $props();

	type Loaded<T> =
		| { status: 'loading' }
		| { status: 'ready'; data: T }
		| { status: 'forbidden' }
		| { status: 'failed' };
	type Onboarding = Extract<
		Awaited<ReturnType<typeof getOnboardingApplicant>>,
		{ ok: true }
	>['data'];
	type Club = Extract<Awaited<ReturnType<typeof getMemberPoints>>, { ok: true }>['data'];
	type Redemption = Club['redemptions'][number];

	let onboarding = $state<Loaded<Onboarding>>({ status: 'loading' });
	let club = $state<Loaded<Club>>({ status: 'loading' });
	let busy = $state(false);

	let reminding = $state(false);
	let contactMethod = $state<ContactMethod>('phone');
	let contactNote = $state('');
	let adjustValue = $state('');
	let adjustNote = $state('');
	let acting = $state<{ item: Redemption; action: 'fulfil' | 'cancel' } | null>(null);

	const settle = <T,>(
		result: { ok: true; data: T } | { ok: false; error: { code: string } }
	): Loaded<T> => {
		if (result.ok) return { status: 'ready', data: result.data };
		return result.error.code === 'FORBIDDEN' ? { status: 'forbidden' } : { status: 'failed' };
	};

	async function loadOnboarding() {
		onboarding = settle(await getOnboardingApplicant(userId));
	}
	async function loadClub() {
		club = settle(await getMemberPoints(userId));
	}

	$effect(() => {
		void loadOnboarding();
		void loadClub();
	});

	const person = $derived(onboarding.status === 'ready' ? onboarding.data.applicant : null);

	const remindable = $derived(person !== null && canRemind(person));

	const milestones = (data: Onboarding) => [
		{ label: m.admin_onboarding_milestone_signed_up(), at: data.applicant.dates.signedUp },
		{ label: m.admin_onboarding_milestone_submitted(), at: data.applicant.dates.submitted },
		{ label: m.admin_onboarding_milestone_approved(), at: data.applicant.dates.approved },
		{ label: m.admin_onboarding_milestone_first_care(), at: data.applicant.dates.firstCare },
		{ label: m.admin_onboarding_last_active(), at: data.applicant.dates.lastActive }
	];

	async function confirmReminder() {
		if (!person || busy) return;
		busy = true;
		const result = await sendOnboardingReminder(userId);
		busy = false;
		reminding = false;
		if (result.ok) {
			toast.success(m.admin_onboarding_reminder_sent({ name: person.name }));
			await loadOnboarding();
		} else {
			toast.error(adminOnboardingErrorMessage(result.error));
		}
	}

	async function saveContact(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		busy = true;
		const result = await logOnboardingContact(userId, {
			method: contactMethod,
			note: contactNote.trim() === '' ? null : contactNote.trim()
		});
		busy = false;
		if (result.ok) {
			toast.success(m.admin_onboarding_contact_logged());
			contactNote = '';
			await loadOnboarding();
		} else {
			toast.error(adminOnboardingErrorMessage(result.error));
		}
	}

	async function submitAdjustment(event: SubmitEvent) {
		event.preventDefault();
		if (!person || busy) return;
		const points = Number(adjustValue);
		const problem = adjustmentProblem(points, adjustNote);
		if (problem) {
			toast.error(problem);
			return;
		}
		busy = true;
		const result = await adjustPoints({ email: person.email, points, note: adjustNote.trim() });
		busy = false;
		if (result.ok) {
			toast.success(m.admin_points_adjusted({ balance: formatPoints(result.data.balance) }));
			adjustValue = '';
			adjustNote = '';
			await loadClub();
		} else {
			toast.error(pointsErrorMessage(result.error));
		}
	}

	async function confirmRedemption() {
		if (!acting || busy) return;
		busy = true;
		const { item, action } = acting;
		const result = await resolvePointsRedemption(item.id, { action, note: null });
		busy = false;
		acting = null;
		if (result.ok) {
			toast.success(action === 'fulfil' ? m.admin_points_fulfilled() : m.admin_points_cancelled());
		} else {
			toast.error(pointsErrorMessage(result.error));
		}
		await loadClub();
	}
</script>

{#snippet unavailable(status: 'forbidden' | 'failed' | 'loading')}
	{#if status === 'loading'}
		<div class="flex justify-center py-5">
			<span class="loading loading-spinner text-primary"></span>
		</div>
	{:else}
		<p class="mt-2 text-sm text-base-content-muted">
			{status === 'forbidden'
				? m.admin_users_details_no_access()
				: m.admin_users_details_unavailable()}
		</p>
	{/if}
{/snippet}

<div class="mx-auto max-w-3xl" data-testid="user-details">
	<a class="link text-sm link-secondary" href={resolve('/admin/users')}>
		← {m.admin_users_details_back()}
	</a>
	<h1 class="mt-2 text-2xl font-bold text-base-content lg:text-[26px]">
		{person?.name ?? m.admin_users_details()}
	</h1>
	{#if person}
		<p class="mt-1 text-sm text-base-content-muted">
			{person.email}{#if person.phoneNumber}
				· {person.phoneNumber}{/if}
			· {person.role === 'family' ? m.admin_onboarding_family() : m.admin_onboarding_helper()}
			{#if person.banned}· {m.admin_onboarding_banned()}{/if}
		</p>
	{/if}

	<section
		class="mt-6 rounded-xl border border-card-border bg-base-100 p-5"
		data-testid="user-details-onboarding"
	>
		<h2 class="text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.admin_users_details_onboarding()}
		</h2>
		{#if onboarding.status === 'ready'}
			{@const data = onboarding.data}
			<p class="mt-2 text-sm font-semibold text-base-content">
				{stageText(data.applicant)}
				{#if data.applicant.stage}
					<span class="font-normal text-base-content-muted">
						· {m.admin_onboarding_steps_done({
							done: data.applicant.stage.completed,
							total: data.applicant.stage.total
						})}
					</span>
				{/if}
			</p>
			<dl class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-5">
				{#each milestones(data) as milestone (milestone.label)}
					<div>
						<dt class="text-[11.5px] text-outline">{milestone.label}</dt>
						<dd class="text-base-content">{milestone.at ? formatDate(milestone.at) : '—'}</dd>
					</div>
				{/each}
			</dl>
			<div class="mt-3 flex flex-wrap items-center gap-3">
				<p class="text-[12.5px] text-base-content-muted">
					{m.admin_onboarding_reminders_sent({ count: data.applicant.reminders.sent })}
					{#if data.applicant.reminders.unsubscribed}· {m.admin_onboarding_unsubscribed()}{/if}
					{#if data.applicant.reminders.bounced}· {m.admin_onboarding_bounced()}{/if}
				</p>
				<button
					type="button"
					class="btn btn-outline btn-sm"
					data-testid="user-details-remind"
					disabled={!remindable || busy}
					title={remindable ? undefined : m.admin_onboarding_cannot_remind()}
					onclick={() => (reminding = true)}
				>
					<i class="las la-envelope" aria-hidden="true"></i>{m.admin_onboarding_send_reminder()}
				</button>
			</div>

			<h3 class="mt-5 text-[12.5px] font-semibold text-base-content">
				{m.admin_users_details_contact_heading()}
			</h3>
			{#if data.outreach.length === 0}
				<p class="mt-1 text-sm text-base-content-muted">{m.admin_onboarding_never_contacted()}</p>
			{:else}
				<ul class="mt-1.5 flex flex-col gap-2">
					{#each data.outreach as entry (entry.id)}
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
			<form
				class="mt-3 flex flex-wrap items-start gap-2"
				onsubmit={saveContact}
				data-testid="user-details-contact"
			>
				<select
					class="select w-40 select-sm"
					aria-label={m.admin_onboarding_contact_how()}
					bind:value={contactMethod}
				>
					{#each ['phone', 'text', 'email', 'other'] as method (method)}
						<option value={method}>{contactMethodLabel(method as ContactMethod)}</option>
					{/each}
				</select>
				<input
					type="text"
					class="input input-sm min-w-0 flex-1"
					maxlength="2000"
					placeholder={m.admin_onboarding_contact_note()}
					bind:value={contactNote}
				/>
				<button type="submit" class="btn btn-sm btn-primary" disabled={busy}>
					{m.admin_onboarding_log_contact()}
				</button>
			</form>
		{:else}
			{@render unavailable(onboarding.status)}
		{/if}
	</section>

	<section
		class="mt-4 rounded-xl border border-card-border bg-base-100 p-5"
		data-testid="user-details-club"
	>
		<h2 class="text-[11px] font-semibold tracking-[0.1em] text-neutral uppercase">
			{m.admin_users_details_club()}
		</h2>
		{#if club.status === 'ready'}
			{@const data = club.data}
			<p class="mt-2 text-xl font-bold text-base-content" data-testid="user-details-balance">
				{m.admin_users_details_balance({ points: formatPoints(data.balance) })}
			</p>

			{#if person}
				<form
					class="mt-3 flex flex-wrap items-start gap-2"
					onsubmit={submitAdjustment}
					data-testid="user-details-adjust"
				>
					<input
						type="number"
						step="1"
						class="input input-sm w-28"
						aria-label={m.admin_points_adjust_points()}
						placeholder={m.admin_points_adjust_points()}
						bind:value={adjustValue}
					/>
					<input
						type="text"
						class="input input-sm min-w-0 flex-1"
						maxlength="200"
						aria-label={m.admin_points_adjust_reason()}
						placeholder={m.admin_points_adjust_reason()}
						bind:value={adjustNote}
					/>
					<button type="submit" class="btn btn-sm btn-primary" disabled={busy}>
						{m.admin_points_adjust_submit()}
					</button>
				</form>
				<p class="mt-1 text-[11.5px] text-outline">{m.admin_points_adjust_help()}</p>
			{:else}
				<p class="mt-2 text-[12.5px] text-base-content-muted">
					{m.admin_users_details_adjust_no_email()}
				</p>
			{/if}

			{#if data.redemptions.length > 0}
				<h3 class="mt-5 text-[12.5px] font-semibold text-base-content">
					{m.admin_users_details_requests()}
				</h3>
				<ul class="mt-1.5 flex flex-col gap-2">
					{#each data.redemptions as redemption (redemption.id)}
						<li
							class="flex flex-wrap items-center gap-3 rounded-lg border border-card-border px-3 py-2 text-sm"
						>
							<span class="min-w-0 flex-1 text-base-content">
								{rewardLabel(redemption.rewardKey)}
								<span class="text-outline">
									· {m.points_cost({ points: formatPoints(redemption.points) })}
									· {formatDate(redemption.createdAt)}
								</span>
							</span>
							{#if redemption.status === 'requested'}
								<button
									type="button"
									class="btn btn-xs btn-primary"
									disabled={busy}
									onclick={() => (acting = { item: redemption, action: 'fulfil' })}
								>
									{m.admin_points_mark_fulfilled()}
								</button>
								<button
									type="button"
									class="btn btn-outline btn-xs"
									disabled={busy}
									onclick={() => (acting = { item: redemption, action: 'cancel' })}
								>
									{m.admin_points_cancel_refund()}
								</button>
							{:else}
								<span class="text-[12.5px] text-base-content-muted">
									{redemptionStatusLabel(redemption.status)}
								</span>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}

			<h3 class="mt-5 text-[12.5px] font-semibold text-base-content">
				{m.points_history_heading()}
			</h3>
			{#if data.entries.length === 0}
				<p class="mt-1 text-sm text-base-content-muted">{m.admin_users_details_no_history()}</p>
			{:else}
				<ul class="mt-1.5 flex flex-col gap-1.5">
					{#each data.entries as entry (entry.id)}
						<li class="flex items-center gap-3 text-sm">
							<span class="min-w-0 flex-1 truncate text-base-content">
								{entryLabel(entry.kind)}
								<span class="text-outline">
									· {formatDate(entry.createdAt)}{#if entry.note}
										· {entry.note}{/if}
								</span>
							</span>
							<span
								class="font-semibold whitespace-nowrap {entry.points > 0
									? 'text-success'
									: 'text-base-content-muted'}"
							>
								{signedPoints(entry.points)}
							</span>
						</li>
					{/each}
				</ul>
				{#if data.entriesTruncated}
					<p class="mt-1.5 text-xs text-outline">
						{m.points_history_truncated({ count: data.entries.length })}
					</p>
				{/if}
			{/if}
		{:else}
			{@render unavailable(club.status)}
		{/if}
	</section>
</div>

<ConfirmDialog
	open={reminding && person !== null}
	title={m.admin_onboarding_remind_title({ name: person?.name ?? '' })}
	body={person
		? m.admin_onboarding_remind_body({ step: stageText(person), email: person.email })
		: ''}
	confirmLabel={m.admin_onboarding_send_reminder()}
	confirmClass="btn-primary"
	{busy}
	onconfirm={() => void confirmReminder()}
	oncancel={() => (reminding = false)}
/>

<ConfirmDialog
	open={acting !== null}
	title={acting?.action === 'cancel'
		? m.admin_points_cancel_title()
		: m.admin_points_fulfil_title()}
	body={acting === null
		? ''
		: acting.action === 'cancel'
			? m.admin_points_cancel_body({
					points: formatPoints(acting.item.points),
					name: person?.name ?? ''
				})
			: m.admin_points_fulfil_body({
					name: person?.name ?? '',
					reward: rewardLabel(acting.item.rewardKey)
				})}
	confirmLabel={acting?.action === 'cancel'
		? m.admin_points_cancel_refund()
		: m.admin_points_mark_fulfilled()}
	cancelLabel={m.common_back()}
	confirmClass={acting?.action === 'cancel' ? 'btn-error' : 'btn-primary'}
	{busy}
	onconfirm={() => void confirmRedemption()}
	oncancel={() => (acting = null)}
/>

<script lang="ts">
	// Shown when submitting for review is refused because something is still
	// missing: a list the applicant can act on, one link per item. A toast is
	// too small and too short-lived for that (other submit errors stay toasts).
	import type { ApprovalBlocker } from './error-messages';
	import type { ApplicantRole } from '$lib/onboarding.svelte';
	import { submitBlockerRows } from '$lib/submit-blockers';
	import { m } from '$lib/paraglide/messages';

	interface Props {
		open: boolean;
		role: ApplicantRole;
		blockers: ReadonlyArray<ApprovalBlocker>;
		onclose: () => void;
	}

	let { open, role, blockers, onclose }: Props = $props();

	const rows = $derived(submitBlockerRows(role, blockers));
</script>

{#if open}
	<div
		class="modal modal-open"
		role="dialog"
		aria-modal="true"
		aria-labelledby="submit-blockers-title"
		tabindex="-1"
		data-testid="submit-blockers-dialog"
		onkeydown={(event) => {
			if (event.key === 'Escape') onclose();
		}}
	>
		<div
			class="modal-box max-w-lg border border-card-border"
			tabindex="-1"
			{@attach (box) => box.focus()}
		>
			<h3 id="submit-blockers-title" class="font-display text-xl font-bold text-base-content">
				{m.submit_blockers_title()}
			</h3>
			<p class="pt-2 pb-4 text-sm text-base-content-muted">
				{rows.length > 0 ? m.submit_blockers_intro() : m.approval_incomplete_generic()}
			</p>
			{#if rows.length > 0}
				<ul class="space-y-2">
					{#each rows as row (row.key)}
						<li
							class="flex items-center gap-3 rounded-box border border-card-border bg-base-100 p-3"
							data-blocker={row.key}
						>
							<i class="la {row.icon} shrink-0 text-xl text-primary" aria-hidden="true"></i>
							<span class="min-w-0 flex-1 text-sm text-base-content">{row.text}</span>
							{#if row.action}
								<a
									href={row.action.href}
									class="btn shrink-0 btn-outline btn-sm btn-secondary"
									onclick={onclose}
								>
									{row.action.label}
								</a>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			<div class="modal-action">
				<button type="button" class="btn btn-ghost" onclick={onclose}>
					{m.common_close()}
				</button>
			</div>
		</div>
		<button type="button" class="modal-backdrop" onclick={onclose} aria-label={m.common_close()}
		></button>
	</div>
{/if}

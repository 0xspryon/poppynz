<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		getDevSignInCode,
		getPendingAuth,
		resendSignInCode,
		verifyCode,
		type PendingAuth
	} from '$lib/api/auth';
	import { matchError } from '$lib/api/client';
	import { replaceUrlWhenReady } from '$lib/replace-url';
	import { resolveLanding } from '$lib/role-landing';
	import { toast } from '$lib/toast.svelte';
	import { m } from '$lib/paraglide/messages';

	const CODE_LENGTH = 6;
	const RESEND_COOLDOWN_S = 60;
	const RETRY_MESSAGE = m.auth_retry_message();

	// The mock inbox exists only in local dev builds (UAT #32).
	const devInbox = import.meta.env.DEV;

	let pending: PendingAuth | null = $state(getPendingAuth());
	// Known from the request in this tab, or from the mail's link; asked for
	// otherwise (the page was opened some other way).
	let email = $state(getPendingAuth()?.email ?? '');
	let code = $state('');
	/** The code came from the mail's link (or the mock inbox), not typed. */
	let prefilled = $state(false);
	let verifying = $state(false);
	let resending = $state(false);
	let fillingCode = $state(false);
	let now = $state(Date.now());
	let codeInput: HTMLInputElement | undefined = $state();

	const emailKnown = $derived(pending !== null && pending.email === email);
	const canVerify = $derived(email.includes('@') && code.length === CODE_LENGTH && !verifying);
	const cooldownLeft = $derived(
		emailKnown && pending
			? Math.max(0, RESEND_COOLDOWN_S - Math.floor((now - pending.sentAt) / 1000))
			: 0
	);
	const countdown = $derived(
		`${Math.floor(cooldownLeft / 60)}:${String(cooldownLeft % 60).padStart(2, '0')}`
	);

	/** Digits only, at most six: pasted "123 456" or "123-456" still fits. */
	const setCode = (value: string) => {
		code = value.replace(/\D/g, '').slice(0, CODE_LENGTH);
	};

	onMount(() => {
		// The mail's button opens this page with the email and code in the
		// fragment. Fill them in, then drop the fragment so the code does not
		// linger in history. Nothing is spent until the person confirms.
		const fragment = new URLSearchParams(window.location.hash.slice(1));
		const linkedEmail = fragment.get('email');
		const linkedCode = fragment.get('code');
		if (linkedEmail) email = linkedEmail;
		if (linkedCode) {
			setCode(linkedCode);
			prefilled = code.length === CODE_LENGTH;
		}
		if (linkedEmail || linkedCode) replaceUrlWhenReady(resolve('/auth/check-email'));

		const timer = setInterval(() => (now = Date.now()), 1000);
		return () => clearInterval(timer);
	});

	async function verify(event: SubmitEvent) {
		event.preventDefault();
		if (!canVerify) return;
		verifying = true;
		const result = await verifyCode({ email, code });
		if (result.ok) {
			const target = (await resolveLanding(result.data.role)) ?? resolve('/');
			await goto(target, { replaceState: true });
			return;
		}
		verifying = false;
		const spent = result.error.code === 'CODE_EXPIRED' || result.error.code === 'TOO_MANY_ATTEMPTS';
		toast.error(
			matchError(result.error, {
				INVALID_CODE: () => m.auth_code_invalid(),
				CODE_EXPIRED: () => m.auth_code_expired(),
				TOO_MANY_ATTEMPTS: () => m.auth_code_too_many_attempts(),
				ACCOUNT_SUSPENDED: () => m.auth_code_account_suspended(),
				CROSS_SITE_REQUEST: () => RETRY_MESSAGE,
				INVALID_VERIFY_CODE_INPUT: () => m.auth_code_invalid_input(),
				VERIFY_CODE_FAILED: () => RETRY_MESSAGE,
				INTERNAL_SERVER_ERROR: () => RETRY_MESSAGE,
				UNEXPECTED: () => RETRY_MESSAGE
			}),
			{ title: m.auth_code_error_title() }
		);
		prefilled = false;
		if (spent) code = '';
		await tick();
		codeInput?.select();
	}

	async function resend() {
		if (resending || cooldownLeft > 0 || !email.includes('@')) return;
		resending = true;
		const result = await resendSignInCode(email);
		resending = false;
		if (result === null) return;
		if (result.ok) {
			pending = result.data;
			code = '';
			prefilled = false;
			toast.success(m.auth_code_new_sent());
			await tick();
			codeInput?.focus();
			return;
		}
		toast.error(
			matchError(result.error, {
				USER_ALREADY_EXISTS: () => m.auth_error_user_exists_sign_in(),
				USER_NOT_FOUND: () => m.auth_check_email_user_not_found(),
				INVALID_SIGNUP_INPUT: () => m.auth_error_invalid_email(),
				INVALID_SIGNIN_INPUT: () => m.auth_error_invalid_email(),
				SIGNUP_INTENT_FAILED: () => m.auth_check_email_resend_failed(),
				SIGNUP_USER_LOOKUP_FAILED: () => m.auth_check_email_resend_failed(),
				SIGNUP_CODE_FAILED: () => m.auth_check_email_resend_failed(),
				SIGNIN_USER_LOOKUP_FAILED: () => m.auth_check_email_resend_failed(),
				SIGNIN_CODE_FAILED: () => m.auth_check_email_resend_failed(),
				INTERNAL_SERVER_ERROR: () => m.auth_check_email_resend_failed(),
				UNEXPECTED: () => m.auth_check_email_resend_failed()
			})
		);
	}

	/** Dev only: fills in the real code the API just mailed. */
	async function fillLatestCode() {
		if (!email.includes('@') || fillingCode) return;
		fillingCode = true;
		const result = await getDevSignInCode(email);
		fillingCode = false;
		if (result.ok) {
			setCode(result.data.code);
			prefilled = true;
		} else {
			toast.error(
				result.error.code === 'DEV_INBOX_EMPTY'
					? m.auth_dev_inbox_empty()
					: m.auth_dev_inbox_unavailable(),
				{ title: m.auth_dev_no_code_title() }
			);
		}
	}
</script>

<svelte:head>
	<title>{m.shell_page_title({ title: m.auth_check_email_title() })}</title>
</svelte:head>

<div class="max-w-form lg:my-auto lg:pb-12">
	<div class="mb-6 flex size-20 items-center justify-center rounded-pill bg-base-400">
		<i class="las la-envelope text-4xl text-primary" aria-hidden="true"></i>
	</div>

	<h2 class="mb-2.5 font-display text-3xl font-bold text-base-content lg:text-4xl">
		{m.auth_check_email_title()}
	</h2>

	<form onsubmit={verify}>
		{#if email && emailKnown}
			<p class="mb-1 text-base text-base-content-muted">{m.auth_check_email_sent_to()}</p>
			<p class="mb-6 text-base font-semibold text-secondary">{email}</p>
		{:else}
			<p class="mb-4 text-base text-base-content-muted">{m.auth_check_email_sent_to()}</p>
			<fieldset class="fieldset mb-4">
				<legend class="fieldset-legend">{m.auth_email_label()}</legend>
				<label class="input input-lg w-full">
					<i class="las la-envelope text-outline" aria-hidden="true"></i>
					<input
						type="email"
						class="grow"
						placeholder={m.auth_email_placeholder()}
						required
						autocomplete="email"
						bind:value={email}
					/>
				</label>
			</fieldset>
		{/if}

		<fieldset class="fieldset mb-4">
			<legend class="fieldset-legend">{m.auth_code_label()}</legend>
			<input
				bind:this={codeInput}
				class="input input-lg w-full max-w-60 text-center font-mono text-2xl tracking-[0.5em]"
				type="text"
				inputmode="numeric"
				autocomplete="one-time-code"
				maxlength={CODE_LENGTH + 1}
				placeholder="••••••"
				required
				aria-describedby={prefilled ? 'code-prefilled' : undefined}
				bind:value={() => code, setCode}
			/>
			{#if prefilled}
				<p id="code-prefilled" class="text-sm text-base-content-muted">
					{m.auth_code_prefilled()}
				</p>
			{/if}
		</fieldset>

		<button type="submit" class="btn btn-block btn-lg btn-primary mb-6" disabled={!canVerify}>
			{#if verifying}
				<span class="loading loading-spinner loading-sm"></span>
			{/if}
			{m.auth_code_submit()} <i class="las la-arrow-right" aria-hidden="true"></i>
		</button>
	</form>

	<p
		class="mb-7 flex max-w-md items-center gap-2.5 rounded-md border border-warning-border
			bg-warning-content px-4 py-3 text-sm font-medium text-warning"
	>
		<i class="las la-clock text-base" aria-hidden="true"></i>
		{m.auth_check_email_expires()}
	</p>

	<div class="mb-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
		{#if cooldownLeft > 0}
			<button class="btn btn-outline" disabled>{m.auth_check_email_resend_in({ countdown })}</button
			>
		{:else}
			<button class="btn btn-outline" onclick={resend} disabled={resending || !email.includes('@')}>
				{#if resending}
					<span class="loading loading-spinner loading-sm"></span>
				{/if}
				{m.auth_check_email_resend()}
			</button>
		{/if}
		<p class="text-sm text-base-content-muted">
			{m.auth_check_email_wrong_email()}
			<a href={resolve('/auth/sign-up')} class="font-semibold text-primary"
				>{m.auth_check_email_start_over()}</a
			>
		</p>
	</div>

	<p class="text-sm leading-relaxed text-outline">
		{m.auth_check_email_spam_hint({ email: email || m.auth_check_email_your_email() })}
	</p>

	{#if devInbox}
		<!-- Dev-only stand-in for the mailbox: fills in the real code the API sent. -->
		<div class="mt-10 rounded-lg border-2 border-dashed border-outline-variant p-4">
			<p
				class="mb-3 flex items-center gap-2 text-xs font-semibold tracking-widest text-outline uppercase"
			>
				<i class="las la-flask text-base" aria-hidden="true"></i>
				{m.auth_dev_inbox_heading()}
			</p>
			<button
				type="button"
				class="btn btn-sm btn-soft btn-secondary"
				disabled={!email.includes('@') || fillingCode}
				onclick={() => void fillLatestCode()}
			>
				<i class="las la-key" aria-hidden="true"></i>
				{m.auth_dev_fill_code()}
			</button>
		</div>
	{/if}
</div>

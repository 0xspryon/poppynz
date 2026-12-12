<script lang="ts">
	import { onMount } from 'svelte';
	import type { DaycareContent } from '#lib/content/daycare.ts';
	import { lang } from '#lib/i18n.ts';

	type Kind = 'family' | 'daycare';
	let { c }: { c: DaycareContent['waitlist'] } = $props();

	let kind = $state<Kind>('family');
	let status = $state<'idle' | 'sending' | 'done'>('idle');
	let toast = $state<string | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	/** Links to #waitlist-daycare open the form on the daycare tab. */
	const syncKindFromHash = () => {
		if (location.hash === '#waitlist-daycare') kind = 'daycare';
		else if (location.hash === '#waitlist') kind = 'family';
	};
	onMount(() => {
		syncKindFromHash();
		window.addEventListener('hashchange', syncKindFromHash);
		return () => window.removeEventListener('hashchange', syncKindFromHash);
	});

	const showToast = (message: string) => {
		toast = message;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 6000);
	};

	/** The api lives on app.<this host> (without a leading www.); on localhost there is no matching api. */
	const endpoint = () => {
		const host = location.host.replace(/^www\./, '');
		return `https://app.${host}/api/v1/daycare-waitlist`;
	};

	const text = (data: FormData, key: string) => {
		const value = String(data.get(key) ?? '').trim();
		return value === '' ? null : value;
	};
	const int = (data: FormData, key: string) => {
		const value = text(data, key);
		return value === null ? null : Number.parseInt(value, 10);
	};

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const form = event.currentTarget as HTMLFormElement;
		const data = new FormData(form);
		status = 'sending';
		try {
			const response = await fetch(endpoint(), {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					kind,
					name: text(data, 'name') ?? '',
					email: text(data, 'email') ?? '',
					phone: text(data, 'phone'),
					postalCode: text(data, 'postalCode') ?? '',
					children: kind === 'family' ? int(data, 'children') : null,
					childAges: kind === 'family' ? text(data, 'childAges') : null,
					startWhen: kind === 'family' ? text(data, 'startWhen') : null,
					daycareName: kind === 'daycare' ? text(data, 'daycareName') : null,
					spots: kind === 'daycare' ? int(data, 'spots') : null,
					agesAccepted: kind === 'daycare' ? text(data, 'agesAccepted') : null,
					notes: text(data, 'notes'),
					language: lang(),
					consent: data.get('consent') === 'on',
					website: text(data, 'website') ?? undefined
				})
			});
			if (response.ok) {
				status = 'done';
				form.reset();
				return;
			}
			showToast(
				response.status === 400 ? c.errors.invalid : response.status === 429 ? c.errors.busy : c.errors.failed
			);
		} catch {
			showToast(c.errors.failed);
		}
		status = 'idle';
	}
</script>

<section id="waitlist" data-section="Waitlist" class="sec wrap">
	<span id="waitlist-daycare" aria-hidden="true"></span>
	<div class="wl card-shadow">
		<div class="stack-24 wl-intro">
			<p class="eyebrow"><span class="dash"></span>{c.eyebrow}</p>
			<h2 class="h2">{c.title}</h2>
			<p class="lead">{c.lead}</p>
		</div>

		{#if status === 'done'}
			<div class="wl-done" role="status">
				<i class="las la-check-circle" aria-hidden="true"></i>
				<h3>{c.thanks.title}</h3>
				<p>{c.thanks.text}</p>
				<button type="button" class="btn-outline-sm" onclick={() => (status = 'idle')}>{c.thanks.again}</button>
			</div>
		{:else}
			<form class="wl-form" onsubmit={submit}>
				<div class="wl-tabs" role="radiogroup" aria-label={c.title}>
					<button type="button" role="radio" aria-checked={kind === 'family'} class:on={kind === 'family'} onclick={() => (kind = 'family')}>
						{c.tabs.family}
					</button>
					<button type="button" role="radio" aria-checked={kind === 'daycare'} class:on={kind === 'daycare'} onclick={() => (kind = 'daycare')}>
						{c.tabs.daycare}
					</button>
				</div>

				<div class="wl-grid">
					{#if kind === 'daycare'}
						<label class="wide">{c.fields.daycareName}<input name="daycareName" required maxlength="160" autocomplete="organization" /></label>
					{/if}
					<label>{c.fields.name}<input name="name" required maxlength="120" autocomplete="name" /></label>
					<label>{c.fields.email}<input name="email" type="email" required maxlength="254" autocomplete="email" /></label>
					<label><span>{c.fields.phone} <small>({c.fields.optional})</small></span><input name="phone" type="tel" maxlength="40" autocomplete="tel" /></label>
					<label>{c.fields.postalCode}<input name="postalCode" required maxlength="10" pattern={'[A-Za-z0-9][A-Za-z0-9 \\-]{1,8}[A-Za-z0-9]'} autocomplete="postal-code" /></label>
					{#if kind === 'family'}
						<label>{c.fields.children}
							<select name="children" required>
								{#each [1, 2, 3, 4, 5, 6] as n (n)}<option value={n}>{n}</option>{/each}
							</select>
						</label>
						<label>{c.fields.childAges}<input name="childAges" maxlength="200" placeholder={c.placeholders.childAges} /></label>
						<label class="wide">{c.fields.startWhen}<input name="startWhen" maxlength="100" placeholder={c.placeholders.startWhen} /></label>
					{:else}
						<label>{c.fields.spots}<input name="spots" type="number" min="0" max="500" required /></label>
						<label>{c.fields.agesAccepted}<input name="agesAccepted" maxlength="200" placeholder={c.placeholders.agesAccepted} /></label>
					{/if}
					<label class="wide"><span>{c.fields.notes} <small>({c.fields.optional})</small></span><textarea name="notes" rows="3" maxlength="1000"></textarea></label>
					<!-- Honeypot: hidden from people and screen readers, so only bots fill it. -->
					<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
					<label class="wide consent"><input type="checkbox" name="consent" required /><span>{c.consent}</span></label>
				</div>

				<button type="submit" class="btn-primary" disabled={status === 'sending'}>
					{status === 'sending' ? c.sending : c.submit}
				</button>
			</form>
		{/if}
	</div>
	{#if toast}
		<div class="wl-toast" role="alert">{toast}</div>
	{/if}
</section>

<style>
	#waitlist-daycare {
		position: relative;
		top: -96px;
		display: block;
	}
	.wl {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
		gap: clamp(32px, 5vw, 64px);
		padding: clamp(28px, 5vw, 56px);
		border-radius: 14px;
		background: #fff;
		border: 1.5px solid #d6e2f2;
	}
	.wl-form {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}
	.wl-tabs {
		display: inline-flex;
		align-self: flex-start;
		padding: 4px;
		border-radius: 999px;
		background: #ecf4ff;
		gap: 4px;
	}
	.wl-tabs button {
		border: 0;
		background: transparent;
		padding: 10px 18px;
		border-radius: 999px;
		font: 600 14px 'Inter', sans-serif;
		color: #1a3375;
		cursor: pointer;
	}
	.wl-tabs button.on {
		background: #1a3375;
		color: #fff;
	}
	.wl-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
		gap: 16px;
	}
	.wl-grid label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font: 600 14px 'Inter', sans-serif;
		color: #1a3375;
	}
	.wl-grid small {
		font-weight: 400;
		color: #444650;
	}
	.wl-grid .wide {
		grid-column: 1 / -1;
	}
	.wl-grid input,
	.wl-grid select,
	.wl-grid textarea {
		font: 400 15px 'Inter', sans-serif;
		padding: 11px 14px;
		border: 1.5px solid #d6e2f2;
		border-radius: 8px;
		background: #f7f9ff;
		color: #1b1b21;
	}
	.wl-grid input:focus,
	.wl-grid select:focus,
	.wl-grid textarea:focus {
		outline: none;
		border-color: #37b5ff;
		box-shadow: 0 0 0 3px rgba(55, 181, 255, 0.15);
	}
	.wl-grid .consent {
		flex-direction: row;
		align-items: flex-start;
		gap: 10px;
		font: 400 14px/1.5 'Inter', sans-serif;
		color: #444650;
	}
	.wl-grid .consent input {
		margin-top: 3px;
		width: 18px;
		height: 18px;
		flex: none;
	}
	.hp {
		position: absolute;
		left: -10000px;
		width: 1px;
		height: 1px;
		overflow: hidden;
	}
	.wl-form button[type='submit'] {
		align-self: flex-start;
	}
	.wl-form button[disabled] {
		opacity: 0.7;
		cursor: progress;
	}
	.wl-done {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
		justify-content: center;
	}
	.wl-done i {
		font-size: 48px;
		color: #0b7a52;
	}
	.wl-done h3 {
		font: 800 26px 'Hanken Grotesk', sans-serif;
		color: #1a3375;
		margin: 0;
	}
	.wl-done p {
		font: 400 16px/1.6 'Inter', sans-serif;
		color: #444650;
		margin: 0;
	}
	.wl-toast {
		position: fixed;
		left: 50%;
		bottom: 24px;
		translate: -50% 0;
		z-index: 50;
		max-width: min(92vw, 480px);
		padding: 14px 20px;
		border-radius: 10px;
		background: #1a3375;
		color: #fff;
		font: 500 15px/1.5 'Inter', sans-serif;
		box-shadow: 0 18px 40px -12px rgba(26, 51, 117, 0.5);
	}
</style>

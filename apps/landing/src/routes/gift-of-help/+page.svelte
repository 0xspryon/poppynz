<script lang="ts">
	import Deco from '#lib/components/Deco.svelte';
	import Faq from '#lib/components/Faq.svelte';
	import { GIFT } from '#lib/content/gift.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { PAGES } from '#lib/site.ts';

	const c = $derived(pick(GIFT));
	const f = $derived(c.form);
	const title = $derived(`${PAGES.gift.title[lang()]} — Poppynz`);

	let choice = $state<number | 'custom'>(100);
	let customDollars = $state<number | null>(null);
	let occasion = $state('just_because');
	let design = $state<'sky' | 'magenta' | 'sunshine'>('magenta');
	let recipientName = $state('');
	let giverName = $state('');
	let message = $state('');
	let status = $state<'idle' | 'sending' | 'done'>('idle');
	let toast = $state<string | null>(null);
	let toastTimer: ReturnType<typeof setTimeout> | undefined;

	const dollars = $derived(choice === 'custom' ? customDollars : choice);
	const money = (value: number) =>
		new Intl.NumberFormat(lang() === 'fr' ? 'fr-CA' : 'en-CA', {
			style: 'currency',
			currency: 'CAD',
			maximumFractionDigits: 0
		}).format(value);
	const occasionLabel = $derived(f.occasions.find((item) => item.value === occasion)?.label);

	const showToast = (text: string) => {
		toast = text;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = null), 6000);
	};

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (status === 'sending' || !dollars) return;
		const data = new FormData(event.currentTarget as HTMLFormElement);
		const text = (key: string) => String(data.get(key) ?? '').trim();
		status = 'sending';
		try {
			// The api lives on app.<this host>, as for the daycare waitlist.
			const response = await fetch(
				`https://app.${location.host.replace(/^www\./, '')}/api/v1/gift-pledges`,
				{
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						giverName: text('giverName'),
						giverEmail: text('giverEmail'),
						recipientName: text('recipientName'),
						recipientEmail: text('recipientEmail'),
						amountCents: Math.round(dollars * 100),
						occasion,
						design,
						message: text('message') || null,
						deliverOn: text('deliverOn') || null,
						language: lang(),
						website: text('website') || undefined
					})
				}
			);
			if (response.ok) {
				status = 'done';
				document.getElementById('gift')?.scrollIntoView({ block: 'start' });
				return;
			}
			showToast(
				response.status === 400 ? f.errors.invalid : response.status === 429 ? f.errors.busy : f.errors.failed
			);
		} catch {
			showToast(f.errors.failed);
		}
		status = 'idle';
	}
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={c.hero.lead} />
</svelte:head>

{#snippet certificate()}
	<div class={['cert', design]} aria-label={f.preview.label} role="img">
		<img src="/assets/logo-mark.svg" alt="" width="56" height="56" />
		<span class="occ">{occasionLabel}</span>
		<strong class="ttl">{f.preview.title(recipientName.trim() || f.preview.someone)}</strong>
		<span class="amt">{dollars ? money(dollars) : '$'}</span>
		<span>{f.preview.towards}</span>
		{#if message.trim()}<em>“{message.trim()}”</em>{/if}
		<b>{f.preview.from(giverName.trim() || f.preview.you)}</b>
		<small>{f.preview.pledge}</small>
	</div>
{/snippet}

<section data-section="Hero" class="sec" style="position:relative;text-align:center">
	<Deco />
	<div class="hero-copy" style="gap:22px;align-items:center;max-width:760px;margin:0 auto">
		<p class="eyebrow" style="color:#b01b80"><span class="dash"></span>{c.hero.eyebrow}</p>
		<h1 style="font:var(--font-h1);letter-spacing:-.02em;color:#1A3375;text-wrap:balance">{c.hero.title}</h1>
		<p style="font:400 19px/1.6 'Inter',sans-serif;color:#444650">{c.hero.lead}</p>
		<a href="#gift" class="btn-primary-15">{c.hero.cta}</a>
		<p class="trust"><i class="las la-check-circle" aria-hidden="true"></i>{c.hero.trust}</p>
	</div>
</section>

<section data-section="How it works" class="band">
	<div class="sec wrap stack-40">
		<div class="stack-16">
			<p class="eyebrow">{c.steps.eyebrow}</p>
			<h2 class="h2">{c.steps.title}</h2>
		</div>
		<ol class="steps">
			{#each c.steps.items as item, i (item.icon)}
				<li class="card">
					<i class="las {item.icon}" aria-hidden="true"></i>
					<h3 class="h3">{i + 1}. {item.title}</h3>
					<p class="body-15">{item.text}</p>
				</li>
			{/each}
		</ol>
	</div>
</section>

<section id="gift" data-section="Gift form">
	<div class="sec wrap stack-40">
		<div class="stack-16">
			<p class="eyebrow">{f.eyebrow}</p>
			<h2 class="h2">{f.title}</h2>
		</div>
		{#if status === 'done'}
			<div class="card-white done" role="status">
				<i class="las la-envelope-open-text" aria-hidden="true"></i>
				<h3 class="h3-lg">{f.thanks.title}</h3>
				<p class="body-16">{f.thanks.text}</p>
				<button type="button" class="btn-outline-sm" onclick={() => (status = 'idle')}>{f.thanks.again}</button>
			</div>
		{:else}
			<form class="layout" onsubmit={submit}>
				<div class="fields">
					<fieldset>
						<legend class="h3">{f.amountTitle}</legend>
						<div class="amounts">
							{#each f.amounts as item (item.dollars)}
								<label class={['amount', choice === item.dollars && 'on']}>
									<input type="radio" name="amount" value={item.dollars} bind:group={choice} />
									<b>{money(item.dollars)}</b><span>{item.name}</span><small>{item.text}</small>
								</label>
							{/each}
							<label class={['amount', choice === 'custom' && 'on']}>
								<input type="radio" name="amount" value="custom" bind:group={choice} />
								<b><i class="las la-pen" aria-hidden="true"></i></b><span>{f.custom.name}</span><small>{f.custom.text}</small>
							</label>
						</div>
						{#if choice === 'custom'}
							<label class="field">{f.custom.label}
								<input type="number" min="25" max="1000" step="1" required bind:value={customDollars} />
							</label>
						{/if}
					</fieldset>

					<fieldset>
						<legend class="h3">{f.styleTitle}</legend>
						<div class="grid">
							<label class="field">{f.occasionLabel}
								<select bind:value={occasion}>
									{#each f.occasions as item (item.value)}<option value={item.value}>{item.label}</option>{/each}
								</select>
							</label>
							<div class="field" role="radiogroup" aria-label={f.designLabel}>
								{f.designLabel}
								<div class="designs">
									{#each f.designs as item (item.value)}
										<label class={['design', item.value, design === item.value && 'on']} title={item.label}>
											<input type="radio" name="design" value={item.value} aria-label={item.label} bind:group={design} />
										</label>
									{/each}
								</div>
							</div>
						</div>
					</fieldset>

					<fieldset>
						<legend class="h3">{f.peopleTitle}</legend>
						<div class="grid">
							<label class="field">{f.recipientName}<input name="recipientName" required maxlength="60" autocomplete="off" bind:value={recipientName} /></label>
							<label class="field">{f.recipientEmail}<input name="recipientEmail" type="email" required maxlength="254" autocomplete="off" /></label>
							<label class="field">{f.giverName}<input name="giverName" required maxlength="60" autocomplete="name" bind:value={giverName} /></label>
							<label class="field">{f.giverEmail}<input name="giverEmail" type="email" required maxlength="254" autocomplete="email" /></label>
							<label class="field wide"><span>{f.message} <small>({f.optional})</small></span><textarea name="message" rows="3" maxlength="500" bind:value={message}></textarea></label>
							<label class="field"><span>{f.when} <small>({f.optional})</small></span><input name="deliverOn" type="date" /></label>
							<p class="hint">{f.whenHint}</p>
							<!-- Honeypot: hidden from people and screen readers, so only bots fill it. -->
							<label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off" /></label>
							<label class="agree wide"><input type="checkbox" required /><span>{f.agree}</span></label>
						</div>
					</fieldset>
					<button type="submit" class="btn-primary" disabled={status === 'sending'}>
						{status === 'sending' ? f.sending : f.submit}
					</button>
				</div>
				<div class="side">{@render certificate()}</div>
			</form>
		{/if}
	</div>
</section>

<Faq eyebrow={c.faq.eyebrow} title={c.faq.title} note={c.faq.note} faqs={c.faq.items} />

{#if toast}<div class="toast" role="alert">{toast}</div>{/if}

<style>
	#gift {
		scroll-margin-top: 72px;
	}
	.steps {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
		gap: 16px;
	}
	.steps i {
		font-size: 34px;
		color: #b01b80;
	}
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 40px;
	}
	@media (min-width: 960px) {
		.layout {
			grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
		}
		.side {
			position: sticky;
			top: 110px;
			align-self: start;
		}
	}
	.fields {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 32px;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
	}
	legend {
		margin-bottom: 14px;
		padding: 0;
	}
	.amounts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 12px;
		margin-bottom: 14px;
	}
	.amount {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 18px;
		border-radius: 12px;
		border: 2px solid #f5c9e4;
		background: #fff;
		cursor: pointer;
		font: 600 15px/1.3 'Inter', sans-serif;
		color: #1a3375;
	}
	.amount b {
		font: 800 26px 'Hanken Grotesk', sans-serif;
	}
	.amount small {
		font-weight: 400;
		font-size: 13px;
		color: #444650;
	}
	.amount.on {
		border-color: #ea42b9;
		background: #fce3f4;
	}
	.amount input,
	.design input {
		position: absolute;
		opacity: 0;
		inset: 0;
		cursor: pointer;
	}
	.amount:focus-within,
	.design:focus-within {
		box-shadow: 0 0 0 3px rgba(55, 181, 255, 0.45);
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
		gap: 16px;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font: 600 14px 'Inter', sans-serif;
		color: #1a3375;
	}
	.wide {
		grid-column: 1 / -1;
	}
	.field small {
		font-weight: 400;
		color: #444650;
	}
	.field > input,
	.field select,
	.field textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 12px 14px;
		border-radius: 8px;
		border: 1.5px solid #c5c6d2;
		background: #fff;
		font: 400 16px 'Inter', sans-serif;
		color: #001e30;
	}
	.field input:focus,
	.field select:focus,
	.field textarea:focus {
		outline: none;
		border-color: #37b5ff;
		box-shadow: 0 0 0 3px rgba(55, 181, 255, 0.2);
	}
	.hint {
		align-self: end;
		font: 400 13px/1.5 'Inter', sans-serif;
		color: #444650;
	}
	.hp {
		position: absolute;
		left: -9999px;
	}
	.agree {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		font: 400 14px/1.5 'Inter', sans-serif;
		color: #444650;
	}
	.agree input {
		margin-top: 3px;
	}
	.designs {
		display: flex;
		gap: 10px;
	}
	.design {
		position: relative;
		width: 46px;
		height: 46px;
		border-radius: 999px;
		border: 2px solid #fff;
		outline: 1.5px solid #d6e2f2;
	}
	.design.on {
		outline: 3px solid #1a3375;
	}
	.sky {
		background: #e1f0ff;
		border-color: #8fcdff;
	}
	.magenta {
		background: #fce3f4;
		border-color: #ea42b9;
	}
	.sunshine {
		background: #fff6d9;
		border-color: #f5c542;
	}
	.cert {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding: 32px 24px;
		border-radius: 16px;
		border-width: 2px;
		border-style: solid;
		text-align: center;
		font: 400 14px/1.5 'Inter', sans-serif;
		color: #1a3375;
		overflow-wrap: anywhere;
	}
	.cert .occ {
		font: 600 12px 'Inter', sans-serif;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	.cert .ttl {
		font: 800 26px/1.15 'Hanken Grotesk', sans-serif;
		text-wrap: balance;
	}
	.cert .amt {
		font: 800 48px/1 'Hanken Grotesk', sans-serif;
	}
	.cert em {
		white-space: pre-line;
		font-size: 16px;
	}
	.cert small {
		font-size: 12px;
	}
	.done {
		align-items: center;
		text-align: center;
	}
	.done i {
		font-size: 44px;
		color: #b01b80;
	}
	.fields .btn-primary {
		align-self: flex-start;
		border: 0;
		cursor: pointer;
	}
	.toast {
		position: fixed;
		left: 50%;
		bottom: 24px;
		z-index: 40;
		transform: translateX(-50%);
		max-width: calc(100vw - 48px);
		padding: 14px 20px;
		border-radius: 10px;
		background: #8c1d18;
		color: #fff;
		font: 500 15px 'Inter', sans-serif;
	}
</style>

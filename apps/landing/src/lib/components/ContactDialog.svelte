<script lang="ts">
	import { contact } from '#lib/contact.svelte.ts';
	import { SUPPORT_EMAIL } from '#lib/site.ts';
	import { m } from '#lib/paraglide/messages.js';

	let dialog: HTMLDialogElement;

	$effect(() => {
		if (contact.open && !dialog.open) dialog.showModal();
		if (!contact.open && dialog.open) dialog.close();
	});
</script>

<!-- Escape, the close button and a click on the backdrop all close it; `onclose` keeps the state in step. -->
<dialog
	bind:this={dialog}
	class="contact-dialog"
	aria-labelledby="contact-title"
	onclose={() => (contact.open = false)}
	onclick={(e) => {
		if (e.target === dialog) contact.open = false;
	}}
>
	<div class="contact-card">
		<button type="button" class="contact-close" aria-label={m.contact_close()} onclick={() => (contact.open = false)}>
			<i class="las la-times"></i>
		</button>
		<span class="bubble bubble-48"><i class="las la-envelope-open-text"></i></span>
		<h2 id="contact-title" class="h3-lg">{m.contact_title()}</h2>
		<p class="body-15">{m.contact_body()}</p>
		<a href="mailto:{SUPPORT_EMAIL}" class="btn-primary contact-cta">
			<i class="las la-paper-plane"></i>{m.contact_cta({ email: SUPPORT_EMAIL })}
		</a>
	</div>
</dialog>

<style>
	.contact-dialog {
		padding: 0;
		border: none;
		background: transparent;
		max-width: min(480px, calc(100vw - 32px));
		width: 100%;
	}
	.contact-dialog::backdrop {
		background: rgba(0, 29, 90, 0.45);
		backdrop-filter: blur(2px);
	}
	.contact-dialog[open] {
		animation: pop 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
	}
	.contact-card {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 16px;
		padding: clamp(28px, 5vw, 40px);
		border-radius: 14px;
		border: 1.5px solid #d6e2f2;
		background: #fff;
		box-shadow: 0 28px 60px -30px rgba(0, 29, 90, 0.4);
	}
	.contact-close {
		position: absolute;
		top: 14px;
		right: 14px;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		border: none;
		border-radius: 999px;
		background: #ecf4ff;
		color: #1a3375;
		font-size: 18px;
		cursor: pointer;
	}
	.contact-close:hover {
		background: #d6e2f2;
	}
	.contact-cta {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		margin-top: 8px;
		max-width: 100%;
		overflow-wrap: anywhere;
	}
</style>

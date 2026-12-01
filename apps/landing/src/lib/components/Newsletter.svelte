<script lang="ts">
	import { BLOG_STRINGS } from '#lib/content/blog.ts';
	import { pick } from '#lib/i18n.ts';

	/** Newsletter card with the faded ringing bell, shared by the blog index and articles. */
	let { padding = '0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)' }: { padding?: string } = $props();

	const c = $derived(pick(BLOG_STRINGS).newsletter);
</script>

<section data-section="Newsletter" style="padding:{padding};max-width:1920px;margin:0 auto">
	<div class="newsletter navy shadow-deep">
		<img class="bell" src="/assets/illustrations/bell.svg" width="200" height="220" alt="" aria-hidden="true" />
		<div class="stack-16">
			<p class="eyebrow-light"><span class="dash"></span>{c.eyebrow}</p>
			<h2 style="font:700 clamp(28px,3.2vw,38px)/1.1 'Hanken Grotesk',sans-serif;letter-spacing:-.02em;color:#fff">
				{c.h2}<span class="accent">{c.h2Accent}</span>
			</h2>
			<p style="font:400 16px/1.6 'Inter',sans-serif;color:#B9C6E8">{c.lead}</p>
		</div>
		<!-- A mock-up of the sign-up form, as on the old site: there is no newsletter service yet. -->
		<form onsubmit={(e) => e.preventDefault()}>
			<span class="email">{c.email}</span>
			<button type="submit" class="btn-primary-14" style="display:flex;align-items:center;padding:0 24px;height:52px;border:none;cursor:pointer"
				>{c.button}</button
			>
		</form>
	</div>
</section>

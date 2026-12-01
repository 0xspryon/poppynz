<script lang="ts">
	import { lang } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { pageUrl } from '#lib/site.ts';
</script>

<!-- Prerendered to 404.html and fr/404.html; Caddy serves the one matching the missing URL's language. -->
<svelte:head>
	<title>{m.not_found_meta_title()}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div
	style="display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:24px;min-height:100vh;padding:clamp(56px,8vw,96px) clamp(24px,5vw,96px)"
>
	<a href={pageUrl('home', lang())} class="brand"><img src="/assets/logo-mark.svg" alt="" />poppynz</a>
	<h1 class="h2-cta">{m.not_found_title()}</h1>
	<p style="font:400 18px/1.6 'Inter',sans-serif;color:#444650;max-width:520px">{m.not_found_body()}</p>
	<a href={pageUrl('home', lang())} class="btn-primary">{m.not_found_cta()}</a>
</div>

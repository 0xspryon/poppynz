<script lang="ts">
	import { m } from '#lib/paraglide/messages.js';
	import Newsletter from '#lib/components/Newsletter.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import { BLOG, BLOG_STRINGS, blogBody, blogDate, blogToc } from '#lib/content/blog.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { POLICY } from '#lib/policy.ts';
	import { APP, blogUrl, pageUrl } from '#lib/site.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const SHARE_ICONS = ['la-facebook-f', 'la-linkedin-in', 'la-whatsapp'] as const;

	const s = $derived(pick(BLOG_STRINGS));
	const posts = $derived(pick(BLOG));
	const p = $derived(posts[data.key]);
	const side = $derived(s.sideCards[p.side]);
	const body = $derived(blogBody(data.key, lang()));
	const toc = $derived(blogToc(body));
	const blogHref = $derived(pageUrl('blog', lang()));
	// Share targets for this article: Facebook, LinkedIn, WhatsApp (same order as SHARE_ICONS).
	const shareLinks = $derived.by(() => {
		const url = encodeURIComponent(`${POLICY.siteOrigin}${blogUrl(data.key, lang())}`);
		return [
			`https://www.facebook.com/sharer/sharer.php?u=${url}`,
			`https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
			`https://wa.me/?text=${url}`
		];
	});
</script>

<svelte:head>
	<title>{p.title} — Poppynz</title>
	<meta name="description" content={p.lead} />
</svelte:head>

<section
	data-section="Article header"
	style="padding:clamp(40px,6vw,64px) clamp(24px,5vw,96px) 40px;max-width:1920px;margin:0 auto;display:flex;flex-direction:column;gap:24px;animation:rise .7s cubic-bezier(.2,.8,.2,1) both"
>
	<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px 24px">
		<nav aria-label={m.breadcrumb_label()} class="crumb">
			<a href={blogHref}><i class="las la-arrow-left"></i>{s.article.breadcrumb}</a><span style="color:#C5C6D2">/</span><span
				>{p.category}</span
			>
		</nav>
		<div class="meta" style="margin-left:auto"><span class="chip chip-info">{p.category}</span><span class="rd">{p.readTime}</span></div>
	</div>
	<div style="display:flex;flex-direction:column;gap:20px">
		<h1
			style="font:var(--font-h1);letter-spacing:-.02em;color:#1A3375;text-wrap:balance"
		>
			{p.title}
		</h1>
		<p style="font:400 clamp(17px,1.4vw,20px)/1.6 'Inter',sans-serif;color:#444650;max-width:70ch">{p.lead}</p>
	</div>
	<div
		style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px 32px;padding-top:24px;border-top:1.5px solid #D6E2F2"
	>
		<div class="byline">
			<span class="avatar">{p.author.initial}</span><span style="display:flex;flex-direction:column;gap:2px"
				><span style="font:700 15px 'Hanken Grotesk',sans-serif;color:#001E30"
					>{p.author.name}{#if p.author.role}
						<span style="font:400 13px 'Inter',sans-serif;color:#444650">· {p.author.role}</span>{/if}</span
				><span style="font:400 13px 'Inter',sans-serif;color:#444650"
					>{s.article.published}
					{blogDate(p.published, lang())}{#if p.updated}{` · ${s.article.updated} ${blogDate(p.updated, lang())}`}{/if}</span
				></span
			>
		</div>
		<div style="display:flex;align-items:center;gap:8px">
			<span style="font:500 13px 'Inter',sans-serif;color:#444650;margin-right:4px">{s.article.share}</span>
			{#each SHARE_ICONS as icon, i (icon)}
				<a href={shareLinks[i]} target="_blank" rel="noopener noreferrer" aria-label={s.article.shareOn[i]} class="share"><i class="lab {icon}"></i></a>
			{/each}
		</div>
	</div>
</section>

<section data-section="Hero image" style="padding:0 clamp(24px,5vw,96px) clamp(40px,5vw,64px);max-width:1920px;margin:0 auto">
	<figure style="display:flex;flex-direction:column;gap:12px">
		<div class="shadow-deep" style="height:clamp(260px,42vw,560px);border-radius:14px;overflow:hidden">
			<Photo src={p.hero.src} alt={p.hero.alt} credit={p.hero.creditText} href={p.hero.href} />
		</div>
		<figcaption style="font:400 13px/1.5 'Inter',sans-serif;color:#444650">{p.hero.caption}</figcaption>
	</figure>
</section>

<section data-section="Article body" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px);max-width:1920px;margin:0 auto">
	<div class="article-grid">
		<aside>
			{#if toc.length}
				<p class="eyebrow">{s.article.toc}</p>
				<ol class="toc">
					{#each toc as item (item.id)}
						<li><a href="#{item.id}">{@html item.label}</a></li>
					{/each}
				</ol>
			{/if}
		</aside>

		<article class="prose">
			{@html body}

			<div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:12px">
				{#each p.tags as tag (tag)}
					<a href={blogHref} class="pill">{tag}</a>
				{/each}
			</div>
		</article>

		<aside>
			<div class="side-card card-shadow">
				<span class="bubble"><i class="las la-{side.icon}"></i></span>
				<h3>{side.title}</h3>
				<p>{side.text}</p>
				<a href={APP.signUp} class="btn-primary-14">{side.cta} <i class="las la-arrow-right"></i></a>
			</div>
		</aside>
	</div>
</section>

<section data-section="Keep reading" class="band">
	<div class="sec wrap" style="display:flex;flex-direction:column;gap:32px">
		<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:16px 40px">
			<div style="display:flex;flex-direction:column;gap:12px">
				<p class="eyebrow">{s.article.keepReadingEyebrow}</p>
				<h2 class="h2-sm" style="text-wrap:initial">{p.keepReading}</h2>
			</div>
			<a href={blogHref} class="link-arrow">{s.article.allArticles} <i class="las la-arrow-right"></i></a>
		</div>
		<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:24px">
			{#each p.related as key (key)}
				{@const r = posts[key]}
				<a href={blogUrl(key, lang())} class="related">
					<div class="pic"><Photo src={r.hero.thumb} alt={r.hero.alt} credit={r.hero.creditText} plain /></div>
					<div class="body">
						<div class="meta"><span class="chip chip-info">{r.category}</span><span class="rd">{r.readTime}</span></div>
						<h3>{r.title}</h3>
						<span style="margin-top:auto;font:400 13px 'Inter',sans-serif;color:#444650">{blogDate(r.published, lang())}</span>
					</div>
				</a>
			{/each}
		</div>
	</div>
</section>

<Newsletter padding="clamp(56px,8vw,96px) clamp(24px,5vw,96px)" />

<style>
	.crumb {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		font: 500 14px 'Inter',sans-serif;
		color: #444650;
	}
	.crumb a {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.crumb a:hover {
		transform: translateX(-2px);
	}
	.share {
		display: flex;
		width: 40px;
		height: 40px;
		align-items: center;
		justify-content: center;
		border-radius: 999px;
		border: 1.5px solid #d6e2f2;
		background: #fff;
		font-size: 18px;
		color: #1a3375;
	}
	.share:hover {
		background: #ecf4ff;
		border-color: #8fcdff;
		transform: translateY(-3px) rotate(-4deg);
	}
	.byline {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.byline .avatar {
		width: 44px;
		height: 44px;
		font-size: 15px;
	}
	.article-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 720px) minmax(0, 1fr);
		gap: clamp(24px, 4vw, 64px);
		align-items: start;
	}
	.article-grid > aside {
		position: sticky;
		top: 96px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}
	@media (max-width: 1100px) {
		.article-grid {
			grid-template-columns: minmax(0, 1fr);
			max-width: 760px;
			margin: 0 auto;
		}
		.article-grid > aside {
			position: static;
		}
	}
	.toc {
		display: flex;
		flex-direction: column;
		gap: 2px;
		border-left: 1.5px solid #d6e2f2;
	}
	.toc li {
		margin-left: -1.5px;
	}
	.toc a {
		display: block;
		padding: 8px 14px;
		border-left: 2px solid transparent;
		font: 500 14px/1.4 'Inter',sans-serif;
		color: #444650;
	}
	.toc a:hover {
		color: #1a3375;
		border-left-color: #37b5ff;
		background: #ecf4ff;
	}

	/* The article body comes from content/blog/<key>.<lang>.html through {@html}. */
	.prose {
		display: flex;
		flex-direction: column;
		gap: 26px;
		min-width: 0;
		font: 400 18px/1.7 'Inter',sans-serif;
		color: #1d2a3a;
	}
	.prose :global(.intro) {
		font: 500 21px/1.6 'Inter',sans-serif;
		color: #001e30;
	}
	.prose :global(h2) {
		font: 800 clamp(26px, 2.6vw, 34px)/1.15 'Hanken Grotesk',sans-serif;
		letter-spacing: -0.02em;
		color: #1a3375;
		padding-top: 16px;
		scroll-margin-top: 96px;
	}
	.prose :global(ol) {
		list-style: decimal;
		padding-left: 22px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.prose :global(ol li) {
		display: list-item;
	}
	.prose :global(ul.checks li) {
		display: flex;
	}
	.prose :global(.levels + p),
	.prose :global(.cmp-grid + p) {
		margin-top: 0;
	}
	.prose :global(a.inline) {
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.prose :global(.levels) {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
		gap: 14px;
	}
	.prose :global(.level) {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 22px;
		border-radius: 8px;
		border: 1.5px solid #d6e2f2;
		background: #f7f9ff;
	}
	.prose :global(.level.hi) {
		border-color: #8fcdff;
		background: #ecf4ff;
	}
	.prose :global(.level .n) {
		font: 700 13px 'Inter',sans-serif;
		letter-spacing: 0.08em;
		color: #005782;
	}
	.prose :global(.level h3) {
		font: 700 20px/1.2 'Hanken Grotesk',sans-serif;
		letter-spacing: -0.01em;
		color: #1a3375;
	}
	.prose :global(.level p) {
		font: 400 14px/1.55 'Inter',sans-serif;
		color: #444650;
	}
	.prose :global(.level .tag) {
		margin-top: auto;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font: 600 12px 'Inter',sans-serif;
	}
	.prose :global(.level .tag i) {
		font-size: 16px;
	}
	.prose :global(.cmp-grid) {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
		gap: 16px;
	}
	.prose :global(.cmp) {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 26px;
		border-radius: 12px;
		background: #fff;
		border: 1.5px solid #d6e2f2;
	}
	.prose :global(.cmp h3) {
		display: flex;
		align-items: center;
		gap: 10px;
		font: 700 19px 'Hanken Grotesk',sans-serif;
		color: #1a3375;
	}
	.prose :global(.cmp h3 i) {
		font-size: 22px;
	}
	.prose :global(.cmp ul) {
		display: flex;
		flex-direction: column;
		gap: 10px;
		font: 400 15px/1.5 'Inter',sans-serif;
		color: #444650;
	}
	.prose :global(.cmp li) {
		display: flex;
		gap: 10px;
	}
	.prose :global(.cmp li i) {
		font-size: 18px;
		flex: none;
	}
	.prose :global(.quote) {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 32px;
		border-radius: 12px;
		background: #1a3375;
		color: #fff;
	}
	.prose :global(.quote > i) {
		font-size: 34px;
		color: #37b5ff;
	}
	.prose :global(.quote p) {
		font: 500 italic clamp(20px, 2vw, 26px)/1.4 'Hanken Grotesk',sans-serif;
	}
	.prose :global(.quote footer) {
		font: 400 14px 'Inter',sans-serif;
		color: #b9c6e8;
	}
	.prose :global(.callout) {
		display: flex;
		gap: 14px;
		padding: 20px 22px;
		border-radius: 8px;
		background: #fdebe0;
		border: 1.5px solid #f5c9a8;
	}
	.prose :global(.callout i) {
		flex: none;
		font-size: 22px;
		color: #f26e21;
	}
	.prose :global(.callout p) {
		font: 400 15px/1.55 'Inter',sans-serif;
		color: #001e30;
	}

	.pill {
		padding: 8px 14px;
		border-radius: 999px;
		border: 1.5px solid #d6e2f2;
		background: #fff;
		font: 500 14px 'Inter',sans-serif;
		color: #1a3375;
	}
	.pill:hover {
		background: #ecf4ff;
		border-color: #8fcdff;
		transform: translateY(-3px) rotate(-1deg);
	}
	.side-card {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 26px;
		border-radius: 12px;
		background: #fff;
		border: 1.5px solid #d6e2f2;
	}
	.side-card h3 {
		font: 700 20px/1.2 'Hanken Grotesk',sans-serif;
		letter-spacing: -0.01em;
		color: #1a3375;
	}
	.side-card p {
		font: 400 14px/1.55 'Inter',sans-serif;
		color: #444650;
	}
	.side-card .btn-primary-14 {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 12px 20px;
		font-size: 14px;
	}
	.related {
		display: flex;
		flex-direction: column;
		border-radius: 8px;
		overflow: hidden;
		background: #f7f9ff;
		border: 1.5px solid #d6e2f2;
	}
	.related:hover {
		border-color: #8fcdff;
		transform: translateY(-4px);
	}
	.related .pic {
		height: 200px;
		overflow: hidden;
	}
	.related .body {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 22px;
		flex: 1;
	}
	.related h3 {
		font: 700 21px/1.2 'Hanken Grotesk',sans-serif;
		letter-spacing: -0.01em;
		color: #1a3375;
	}
	.meta {
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.meta .rd {
		font: 400 13px 'Inter',sans-serif;
		color: #444650;
	}
</style>

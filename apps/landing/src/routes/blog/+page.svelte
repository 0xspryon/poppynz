<script lang="ts">
	import Newsletter from '#lib/components/Newsletter.svelte';
	import Photo from '#lib/components/Photo.svelte';
	import { BLOG, BLOG_POSTS, BLOG_STRINGS, blogDate } from '#lib/content/blog.ts';
	import { lang, pick } from '#lib/i18n.ts';
	import { PAGES, blogUrl } from '#lib/site.ts';

	const c = $derived(pick(BLOG_STRINGS).index);
	const posts = $derived(pick(BLOG));
	const [featuredKey, ...gridKeys] = BLOG_POSTS;
	const featured = $derived(posts[featuredKey]);
</script>

<svelte:head>
	<title>{pick(PAGES.blog.title)} — Poppynz</title>
	<meta name="description" content={c.lead} />
</svelte:head>

<section
	data-section="Blog header"
	style="padding:clamp(48px,7vw,72px) clamp(24px,5vw,96px) 40px;display:flex;flex-direction:column;gap:28px"
>
	<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:24px 40px">
		<div style="display:flex;flex-direction:column;gap:14px">
			<p class="eyebrow"><span class="dash"></span>{c.eyebrow}</p>
			<h1 style="font:800 clamp(36px,4.4vw,56px)/1.05 'Hanken Grotesk',sans-serif;letter-spacing:-.02em;color:#1A3375">{c.h1}</h1>
			<p style="font:400 18px/1.6 'Inter',sans-serif;color:#444650;max-width:600px">{c.lead}</p>
		</div>
		<!-- Visual only, as on the old site: there is no search yet. -->
		<form class="search" onsubmit={(e) => e.preventDefault()}>
			<i class="las la-search"></i><span>{c.search}</span>
		</form>
	</div>
	<div style="display:flex;gap:8px;flex-wrap:wrap">
		{#each c.filters as filter (filter)}
			<!-- svelte-ignore a11y_invalid_attribute (a placeholder link, as on the static site) -->
			<a href="#" class="tag">{filter}</a>
		{/each}
	</div>
</section>

<section data-section="Featured post" style="padding:0 clamp(24px,5vw,96px) 48px">
	<a href={blogUrl(featuredKey, lang())} class="featured card-shadow">
		<div style="min-height:440px">
			<Photo src={featured.hero.feature} alt={featured.hero.alt} credit={featured.hero.creditText} plain />
		</div>
		<div style="display:flex;flex-direction:column;gap:18px;padding:48px">
			<div class="meta"><span class="chip chip-info">{featured.category}</span><span class="rd">{featured.readTime}</span></div>
			<h2 style="font:800 clamp(26px,3vw,36px)/1.12 'Hanken Grotesk',sans-serif;letter-spacing:-.02em;color:#1A3375">
				{featured.title}
			</h2>
			<p class="body-16">{featured.lead}</p>
			<div style="display:flex;align-items:center;gap:12px;margin-top:auto">
				<span class="avatar">{featured.author.initial}</span><span style="font:400 14px 'Inter',sans-serif;color:#444650"
					>{featured.author.name} · {blogDate(featured.published, lang())}</span
				>
			</div>
		</div>
	</a>
</section>

<section data-section="Post grid" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)">
	<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:24px">
		{#each gridKeys as key (key)}
			{@const p = posts[key]}
			<a href={blogUrl(key, lang())} class="post card-shadow">
				<div class="pic"><Photo src={p.hero.thumb} alt={p.hero.alt} credit={p.hero.creditText} plain /></div>
				<div class="body">
					<div class="meta"><span class="chip chip-info">{p.category}</span><span class="rd">{p.readTime}</span></div>
					<h3>{p.title}</h3>
					<p class="body-15">{p.lead}</p>
					<span style="margin-top:auto;font:400 13px 'Inter',sans-serif;color:#444650">{blogDate(p.published, lang())}</span>
				</div>
			</a>
		{/each}
	</div>
	<div style="display:flex;justify-content:center;margin-top:48px">
		<!-- svelte-ignore a11y_invalid_attribute (a placeholder link, as on the static site) -->
		<a href="#" class="btn-outline-sm">{c.loadMore}</a>
	</div>
</section>

<Newsletter />

<style>
	.tag {
		padding: 8px 14px;
		border-radius: 999px;
		border: 1.5px solid #d6e2f2;
		background: #fff;
		font: 500 14px 'Inter',sans-serif;
		color: #1a3375;
	}
	.tag:hover {
		background: #ecf4ff;
		border-color: #8fcdff;
		transform: translateY(-4px) rotate(0.6deg);
	}
	.featured {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
		border-radius: 14px;
		overflow: hidden;
		background: #fff;
		border: 1.5px solid #d6e2f2;
	}
	.featured:hover {
		border-color: #8fcdff;
	}
	.post {
		display: flex;
		flex-direction: column;
		border-radius: 8px;
		overflow: hidden;
		background: #fff;
		border: 1.5px solid #d6e2f2;
	}
	.post:hover {
		border-color: #8fcdff;
	}
	.post .pic {
		height: 220px;
		overflow: hidden;
		transition: transform 0.4s;
	}
	.post .pic:hover {
		transform: scale(1.03);
	}
	.post .body {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 24px;
		flex: 1;
	}
	.post h3 {
		font: 700 22px/1.2 'Hanken Grotesk',sans-serif;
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
	.search {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 0 14px;
		height: 48px;
		width: min(100%, 320px);
		border-radius: 8px;
		border: 1.5px solid #c5c6d2;
		background: #fff;
	}
	.search i {
		font-size: 20px;
		color: #757681;
	}
	.search span {
		font: 400 15px 'Inter',sans-serif;
		color: #757681;
	}
</style>

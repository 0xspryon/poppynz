import { HEAD, TAIL, header, footer, photo, newsletter } from '../lib.mjs';
import { posts, bySlug, img } from '../blog-posts.mjs';

const shares = [['la-facebook-f', 'Share on Facebook'], ['la-linkedin-in', 'Share on LinkedIn'], ['la-whatsapp', 'Share on WhatsApp']];
const STYLE = `<style>
.crumb{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font:500 14px 'Inter';color:#444650}
.crumb a{display:inline-flex;align-items:center;gap:6px}
.crumb a:hover{transform:translateX(-2px)}
.share{display:flex;width:40px;height:40px;align-items:center;justify-content:center;border-radius:999px;border:1.5px solid #D6E2F2;background:#fff;font-size:18px;color:#1A3375}
.share:hover{background:#ECF4FF;border-color:#8FCDFF;transform:translateY(-3px) rotate(-4deg)}
.byline{display:flex;align-items:center;gap:12px}
.byline .avatar{width:44px;height:44px;font-size:15px}
.article-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,720px) minmax(0,1fr);gap:clamp(24px,4vw,64px);align-items:start}
.article-grid>aside{position:sticky;top:96px;display:flex;flex-direction:column;gap:14px;min-width:0}
@media (max-width:1100px){.article-grid{grid-template-columns:minmax(0,1fr);max-width:760px;margin:0 auto}.article-grid>aside{position:static}}
.toc{display:flex;flex-direction:column;gap:2px;border-left:1.5px solid #D6E2F2}
.toc li{margin-left:-1.5px}
.toc a{display:block;padding:8px 14px;border-left:2px solid transparent;font:500 14px/1.4 'Inter';color:#444650}
.toc a:hover{color:#1A3375;border-left-color:#37B5FF;background:#ECF4FF}
.prose{display:flex;flex-direction:column;gap:26px;min-width:0;font:400 18px/1.7 'Inter';color:#1D2A3A}
.prose .intro{font:500 21px/1.6 'Inter';color:#001E30}
.prose h2{font:800 clamp(26px,2.6vw,34px)/1.15 'Hanken Grotesk';letter-spacing:-.02em;color:#1A3375;padding-top:16px;scroll-margin-top:96px}
.prose ol{list-style:decimal;padding-left:22px;display:flex;flex-direction:column;gap:10px}
.prose ol li{display:list-item}
.prose ul.checks li{display:flex}
.prose .levels+p,.prose .cmp-grid+p{margin-top:0}
.prose a.inline{font-weight:600;text-decoration:underline;text-underline-offset:.15em}
.levels{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:14px}
.level{display:flex;flex-direction:column;gap:12px;padding:22px;border-radius:8px;border:1.5px solid #D6E2F2;background:#F7F9FF}
.level.hi{border-color:#8FCDFF;background:#ECF4FF}
.level .n{font:700 13px 'Inter';letter-spacing:.08em;color:#005782}
.level h3{font:700 20px/1.2 'Hanken Grotesk';letter-spacing:-.01em;color:#1A3375}
.level p{font:400 14px/1.55 'Inter';color:#444650}
.level .tag{margin-top:auto;display:inline-flex;align-items:center;gap:6px;font:600 12px 'Inter'}
.level .tag i{font-size:16px}
.cmp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:16px}
.cmp{display:flex;flex-direction:column;gap:14px;padding:26px;border-radius:12px;background:#fff;border:1.5px solid #D6E2F2}
.cmp h3{display:flex;align-items:center;gap:10px;font:700 19px 'Hanken Grotesk';color:#1A3375}
.cmp h3 i{font-size:22px}
.cmp ul{display:flex;flex-direction:column;gap:10px;font:400 15px/1.5 'Inter';color:#444650}
.cmp li{display:flex;gap:10px}
.cmp li i{font-size:18px;flex:none}
.quote{display:flex;flex-direction:column;gap:14px;padding:32px;border-radius:12px;background:#1A3375;color:#fff}
.quote>i{font-size:34px;color:#37B5FF}
.quote p{font:500 italic clamp(20px,2vw,26px)/1.4 'Hanken Grotesk'}
.quote footer{font:400 14px 'Inter';color:#B9C6E8}
.callout{display:flex;gap:14px;padding:20px 22px;border-radius:8px;background:#FDEBE0;border:1.5px solid #F5C9A8}
.callout i{flex:none;font-size:22px;color:#F26E21}
.callout p{font:400 15px/1.55 'Inter';color:#001E30}
.pill{padding:8px 14px;border-radius:999px;border:1.5px solid #D6E2F2;background:#fff;font:500 14px 'Inter';color:#1A3375}
.pill:hover{background:#ECF4FF;border-color:#8FCDFF;transform:translateY(-3px) rotate(-1deg)}
.side-card{display:flex;flex-direction:column;gap:16px;padding:26px;border-radius:12px;background:#fff;border:1.5px solid #D6E2F2}
.side-card h3{font:700 20px/1.2 'Hanken Grotesk';letter-spacing:-.01em;color:#1A3375}
.side-card p{font:400 14px/1.55 'Inter';color:#444650}
.side-card .btn-primary-14{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 20px;font-size:14px}
.related{display:flex;flex-direction:column;border-radius:8px;overflow:hidden;background:#F7F9FF;border:1.5px solid #D6E2F2}
.related:hover{border-color:#8FCDFF;transform:translateY(-4px)}
.related .pic{height:200px;overflow:hidden}
.related .body{display:flex;flex-direction:column;gap:12px;padding:22px;flex:1}
.related h3{font:700 21px/1.2 'Hanken Grotesk';letter-spacing:-.01em;color:#1A3375}
.meta{display:flex;gap:10px;align-items:center}
.meta .rd{font:400 13px 'Inter';color:#444650}
</style>
`;

const sideCard = (cta) => cta === 'helper'
  ? `<span class="bubble"><i class="las la-hand-holding-heart"></i></span>
        <h3>Set your services, your rate and your hours</h3>
        <p>Keep 85% of what you earn. No sign-up fee, no monthly fee.</p>
        <a href="/app/auth/sign-up" class="btn-primary-14">Become a helper <i class="las la-arrow-right"></i></a>`
  : `<span class="bubble"><i class="las la-shield-alt"></i></span>
        <h3>Every helper is Vetted before you can find them</h3>
        <p>ID, enhanced record check and VSC, reviewed by a real person.</p>
        <a href="/app/auth/sign-up" class="btn-primary-14">Find a helper <i class="las la-arrow-right"></i></a>`;

const page = (p) => {
  const [src, alt, credit, href] = p.photo;
  const [initial, name, role] = p.author;
  const related = p.related.map(bySlug);
  const html = HEAD(`${p.title} — Poppynz`, STYLE) + header('blog') + `
<section data-section="Article header" style="padding:clamp(40px,6vw,64px) clamp(24px,5vw,96px) 40px;max-width:1920px;margin:0 auto;display:flex;flex-direction:column;gap:24px;animation:rise .7s cubic-bezier(.2,.8,.2,1) both">
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px 24px">
    <nav aria-label="Breadcrumb" class="crumb">
      <a href="/blog"><i class="las la-arrow-left"></i>Blog</a><span style="color:#C5C6D2">/</span><span>${p.tag}</span>
    </nav>
    <div class="meta" style="margin-left:auto"><span class="chip chip-info">${p.tag}</span><span class="rd">${p.read}</span></div>
  </div>
  <div style="display:flex;flex-direction:column;gap:20px">
    <h1 style="font:800 clamp(34px,4.4vw,58px)/1.05 'Hanken Grotesk';letter-spacing:-.02em;color:#1A3375;text-wrap:balance">${p.title}</h1>
    <p style="font:400 clamp(17px,1.4vw,20px)/1.6 'Inter';color:#444650;max-width:70ch">${p.excerpt}</p>
  </div>
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px 32px;padding-top:24px;border-top:1.5px solid #D6E2F2">
    <div class="byline"><span class="avatar">${initial}</span><span style="display:flex;flex-direction:column;gap:2px"><span style="font:700 15px 'Hanken Grotesk';color:#001E30">${name}${role ? ` <span style="font:400 13px 'Inter';color:#444650">· ${role}</span>` : ''}</span><span style="font:400 13px 'Inter';color:#444650">Published ${p.date}${p.updated ? ` · Updated ${p.updated}` : ''}</span></span></div>
    <div style="display:flex;align-items:center;gap:8px">
      <span style="font:500 13px 'Inter';color:#444650;margin-right:4px">Share</span>
      ${shares.map(([icon, label]) => `<a href="#" aria-label="${label}" class="share"><i class="lab ${icon}"></i></a>`).join('\n      ')}
    </div>
  </div>
</section>

<section data-section="Hero image" style="padding:0 clamp(24px,5vw,96px) clamp(40px,5vw,64px);max-width:1920px;margin:0 auto">
  <figure style="display:flex;flex-direction:column;gap:12px">
    <div class="shadow-deep" style="height:clamp(260px,42vw,560px);border-radius:14px;overflow:hidden">${photo({ src: img(src, 1800), alt, credit, href })}</div>
    <figcaption style="font:400 13px/1.5 'Inter';color:#444650">${p.caption}</figcaption>
  </figure>
</section>

<section data-section="Article body" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px);max-width:1920px;margin:0 auto">
  <div class="article-grid">

    <aside>${p.sections.length ? `
      <p class="eyebrow">In this article</p>
      <ol class="toc">
        ${p.sections.map(([id, label]) => `<li><a href="#${id}">${label}</a></li>`).join('\n        ')}
      </ol>` : ''}
    </aside>

    <article class="prose">
      ${p.intro ? `<p class="intro">${p.intro}</p>` : ''}
      ${p.sections.map(([id, h, body]) => `<h2 id="${id}">${h}</h2>\n      ${body}`).join('\n\n      ')}
      ${p.body || ''}

      <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:12px">
        ${p.tags.map((t) => `<a href="/blog" class="pill">${t}</a>`).join('\n        ')}
      </div>
    </article>

    <aside>
      <div class="side-card card-shadow">
        ${sideCard(p.cta)}
      </div>
    </aside>
  </div>
</section>

<section data-section="Keep reading" class="band">
  <div class="sec wrap" style="display:flex;flex-direction:column;gap:32px">
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:16px 40px">
      <div style="display:flex;flex-direction:column;gap:12px"><p class="eyebrow">Keep Reading</p><h2 class="h2-sm" style="text-wrap:initial">${p.moreTitle}</h2></div>
      <a href="/blog" class="link-arrow">All articles <i class="las la-arrow-right"></i></a>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:24px">
      ${related.map((r) => `<a href="/blog/${r.slug}" class="related">
        <div class="pic">${photo({ src: img(r.photo[0], 900), alt: r.photo[1], credit: r.photo[2], href: r.photo[3], plain: true })}</div>
        <div class="body">
          <div class="meta"><span class="chip chip-info">${r.tag}</span><span class="rd">${r.read}</span></div>
          <h3>${r.title}</h3>
          <span style="margin-top:auto;font:400 13px 'Inter';color:#444650">${r.date}</span>
        </div>
      </a>`).join('\n      ')}
    </div>
  </div>
</section>

${newsletter('clamp(56px,8vw,96px) clamp(24px,5vw,96px)')}
` + footer() + TAIL;
  return { file: `blog/${p.slug}.html`, html };
};

export default posts.map(page);

import { HEAD, TAIL, header, footer, photo, newsletter } from '../lib.mjs';
import { posts, img } from '../blog-posts.mjs';

const [featured, ...grid] = posts;
const tags = ['All', 'Safety', 'For families', 'For helpers', 'Rates &amp; fees', 'Agreements', 'Elder care', 'Daycare', 'Our story'];

const html = HEAD('Blog — Poppynz', `<style>
.tag{padding:8px 14px;border-radius:999px;border:1.5px solid #D6E2F2;background:#fff;font:500 14px 'Inter';color:#1A3375}
.tag:hover{background:#ECF4FF;border-color:#8FCDFF;transform:translateY(-4px) rotate(0.6deg)}
.featured{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));border-radius:14px;overflow:hidden;background:#fff;border:1.5px solid #D6E2F2}
.featured:hover{border-color:#8FCDFF}
.post{display:flex;flex-direction:column;border-radius:8px;overflow:hidden;background:#fff;border:1.5px solid #D6E2F2}
.post:hover{border-color:#8FCDFF}
.post .pic{height:220px;overflow:hidden;transition:transform .4s}
.post .pic:hover{transform:scale(1.03)}
.post .body{display:flex;flex-direction:column;gap:12px;padding:24px;flex:1}
.post h3{font:700 22px/1.2 'Hanken Grotesk';letter-spacing:-.01em;color:#1A3375}
.meta{display:flex;gap:10px;align-items:center}
.meta .rd{font:400 13px 'Inter';color:#444650}
.search{display:flex;align-items:center;gap:10px;padding:0 14px;height:48px;width:min(100%,320px);border-radius:8px;border:1.5px solid #C5C6D2;background:#fff}
.search i{font-size:20px;color:#757681}
.search span{font:400 15px 'Inter';color:#757681}
</style>
`) + header('blog') + `
<section data-section="Blog header" style="padding:clamp(48px,7vw,72px) clamp(24px,5vw,96px) 40px;display:flex;flex-direction:column;gap:28px">
  <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:24px 40px">
    <div style="display:flex;flex-direction:column;gap:14px">
      <p class="eyebrow"><span class="dash"></span>The Poppynz blog</p>
      <h1 style="font:800 clamp(36px,4.4vw,56px)/1.05 'Hanken Grotesk';letter-spacing:-.02em;color:#1A3375">Tips &amp; Stories for Busy Families</h1>
      <p style="font:400 18px/1.6 'Inter';color:#444650;max-width:600px">Helpful guides on safety, rates, agreements and everyday care, for families and the Mom Helpers who support them.</p>
    </div>
    <form class="search" onsubmit="return false"><i class="las la-search"></i><span>Search articles</span></form>
  </div>
  <div style="display:flex;gap:8px;flex-wrap:wrap">
    ${tags.map((t) => `<a href="#" class="tag">${t}</a>`).join('\n    ')}
  </div>
</section>

<section data-section="Featured post" style="padding:0 clamp(24px,5vw,96px) 48px">
  <a href="/blog/${featured.slug}" class="featured card-shadow">
    <div style="min-height:440px">${photo({ src: img(featured.photo[0], 1400), alt: featured.photo[1], credit: featured.photo[2], href: featured.photo[3], plain: true })}</div>
    <div style="display:flex;flex-direction:column;gap:18px;padding:48px">
      <div class="meta"><span class="chip chip-info">${featured.tag}</span><span class="rd">${featured.read}</span></div>
      <h2 style="font:800 clamp(26px,3vw,36px)/1.12 'Hanken Grotesk';letter-spacing:-.02em;color:#1A3375">${featured.title}</h2>
      <p class="body-16">${featured.excerpt}</p>
      <div style="display:flex;align-items:center;gap:12px;margin-top:auto"><span class="avatar">${featured.author[0]}</span><span style="font:400 14px 'Inter';color:#444650">${featured.author[1]} · ${featured.date}</span></div>
    </div>
  </a>
</section>

<section data-section="Post grid" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)">
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:24px">
    ${grid.map((p) => `<a href="/blog/${p.slug}" class="post card-shadow">
      <div class="pic">${photo({ src: img(p.photo[0], 900), alt: p.photo[1], credit: p.photo[2], href: p.photo[3], plain: true })}</div>
      <div class="body">
        <div class="meta"><span class="chip chip-info">${p.tag}</span><span class="rd">${p.read}</span></div>
        <h3>${p.title}</h3>
        <p class="body-15">${p.excerpt}</p>
        <span style="margin-top:auto;font:400 13px 'Inter';color:#444650">${p.date}</span>
      </div>
    </a>`).join('\n    ')}
  </div>
  <div style="display:flex;justify-content:center;margin-top:48px"><a href="#" class="btn-outline-sm">Load more articles</a></div>
</section>

${newsletter()}

` + footer() + TAIL;

export default { file: 'blog.html', html };

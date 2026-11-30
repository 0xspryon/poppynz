// Shared partials and helpers for the static build. Output is plain HTML in /site.
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// Cache-busting: Caddy serves /css and /js with a one-day max-age, so link them with a content hash.
const siteDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const ver = (rel) => createHash('md5').update(readFileSync(join(siteDir, rel))).digest('hex').slice(0, 8);
const CSS_URL = `/css/site.css?v=${ver('css/site.css')}`;
const JS_URL = `/js/site.js?v=${ver('js/site.js')}`;
export const HEAD = (title, extra = '') => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="icon" href="/assets/logo-mark.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400..800&family=Inter:wght@400..700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/line-awesome@1.3.0/dist/line-awesome/css/line-awesome.min.css">
<link rel="stylesheet" href="${CSS_URL}">
${extra}</head>
<body>
<div class="site">
`;

export const TAIL = `</div>
<script src="${JS_URL}"></script>
</body>
</html>
`;

const NAV = [
  ['families', 'For families', '/for-families'],
  ['helpers', 'For helpers', '/for-helpers'],
  ['safety', 'Safety &amp; trust', '/safety-and-trust'],
  ['daycare', 'Daycare', '/daycare-matching'],
  ['blog', 'Blog', '/blog'],
];

export const header = (active = '') => `<header class="hdr">
  <a href="/" class="brand"><img src="/assets/logo-mark.svg" alt="">poppynz</a>
  <nav>
    ${NAV.map(([id, label, href]) => `<a href="${href}"${active === id ? ' class="active"' : ''}>${label}${id === 'daycare' ? '<span class="badge-new">New</span>' : ''}</a>`).join('\n    ')}
  </nav>
  <div class="hdr-actions">
    <div class="lang"><span class="on">EN</span><span>FR</span></div>
    <a href="/app/auth/sign-in" class="signin">Sign in</a>
    <a href="/app/auth/sign-up" class="getstarted">Get started</a>
  </div>
</header>
`;

export const footer = () => `<footer class="ftr">
  <div class="ftr-grid">
    <div class="ftr-brand">
      <a href="/" class="brand"><img src="/assets/logo-mark.svg" alt="">poppynz</a>
      <p style="font:400 14px/1.6 'Inter';color:#444650;max-width:320px">Vetted Mom Helpers for Canadian families. Trust runs both ways.</p>
      <p style="display:flex;align-items:flex-start;gap:8px;font:400 13px/1.5 'Inter';color:#444650"><i class="las la-shield-alt" style="font-size:16px;color:#005782"></i>Background-checked · PIPEDA-compliant · End-to-end encrypted</p>
      <a href="mailto:support@poppynz.com" style="font:400 14px 'Inter'">support@poppynz.com</a>
    </div>
    <div class="ftr-col"><span class="label">Poppynz</span><a href="/for-families">For families</a><a href="/for-helpers">For helpers</a><a href="/safety-and-trust">Safety &amp; trust</a><a href="/daycare-matching">Daycare matching</a><a href="#">Pricing &amp; fees</a><a href="#">About</a><a href="/blog">Blog</a></div>
    <div class="ftr-col"><span class="label">Support</span><a href="#">Help &amp; FAQ</a><a href="#">Contact</a><a href="/app/auth/sign-in">Sign in</a><a href="#">Refer someone</a></div>
    <div class="ftr-col"><span class="label">Legal</span><a href="/privacy-policy">Privacy Policy</a><a href="/terms-of-service">Terms of Service</a><a href="/service-agreement">Service Agreement</a></div>
  </div>
  <div class="ftr-bottom">
    <span style="display:inline-flex;align-items:center;gap:6px">© 2026 Poppynz Inc. · Made with care in Toronto, ON <i class="las la-heart heart"></i> · Prices in CAD</span>
    <div class="lang"><span class="on">EN</span><span>FR</span></div>
  </div>
</footer>
`;

export const deco = () => `<div aria-hidden="true" class="deco">
  <span class="d1"></span>
  <span class="d2"></span>
  <i class="las la-star d3"></i>
  <span class="d4"></span>
  <i class="las la-heart d5"></i>
</div>`;

/** Unsplash photo with the same attribution overlay the design's image-slot renders. */
export const photo = ({ src, alt, credit, href, shape = 'rect', plain = false, hideCredit = false }) => {
  const m = /^Photo by (.+) on Unsplash$/.exec(credit);
  const ref = (u) => u + (u.includes('?') ? '&' : '?') + 'utm_source=poppynz&utm_medium=referral';
  // `plain` drops the anchors: a photo that sits inside a card <a> must not nest links.
  const creditHtml = m && !plain
    ? `Photo by <a href="${ref(href)}" target="_blank" rel="noopener noreferrer">${m[1]}</a> on <a href="${ref('https://unsplash.com/')}" target="_blank" rel="noopener noreferrer">Unsplash</a>`
    : credit;
  // `hideCredit` keeps the attribution in the DOM (visually hidden + title) for tiny slots such as avatars.
  const creditEl = hideCredit
    ? `<span class="credit sr-only">${credit}</span>`
    : `<span class="credit">${creditHtml}</span>`;
  return `<figure class="img-slot${shape === 'circle' ? ' circle' : ''}"${hideCredit ? ` title="${credit}"` : ''}><img src="${src}" alt="${alt}" loading="lazy">${creditEl}</figure>`;
};

/** Newsletter card with the faded ringing bell, shared by the blog listing and article pages. */
export const newsletter = (padding = '0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)') => `<section data-section="Newsletter" style="padding:${padding};max-width:1920px;margin:0 auto">
  <div class="newsletter navy shadow-deep">
    <img class="bell" src="/assets/illustrations/bell.svg" width="200" height="220" alt="" aria-hidden="true">
    <div class="stack-16">
      <p class="eyebrow-light"><span class="dash"></span>Once a month</p>
      <h2 style="font:700 clamp(28px,3.2vw,38px)/1.1 'Hanken Grotesk';letter-spacing:-.02em;color:#fff">Stay in the Loop With <span class="accent">Poppynz</span></h2>
      <p style="font:400 16px/1.6 'Inter';color:#B9C6E8">One email a month with new guides and neighbourhoods. Unsubscribe any time, we never share your address.</p>
    </div>
    <form onsubmit="return false">
      <span class="email">you@example.ca</span>
      <a href="#" class="btn-primary-14" style="display:flex;align-items:center;padding:0 24px;height:52px">Subscribe</a>
    </form>
  </div>
</section>
`;

export const video = ({ id, poster, src, page, credit }) => `<div id="${id}" class="media"><video autoplay muted loop playsinline preload="metadata" poster="${poster}"><source src="${src}" type="video/mp4"></video><a href="${page}" target="_blank" rel="noopener" class="media-credit">${credit}</a></div>`;

export const faqSection = ({ note, faqs }) => `<section class="band-top" data-section="FAQ">
  <div class="sec wrap" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:clamp(32px,5vw,64px);align-items:start">
    <div class="faq-head">
      <p class="eyebrow">Frequently Asked Questions</p>
      <h2 class="h2" style="text-wrap:initial">Got Questions? We’ve Got Answers.</h2>
      <p class="body-16">${note}</p>
    </div>
    <div class="faq-list">
      ${faqs.map(([q, a], i) => `<div class="faq${i === 0 ? ' open' : ''}">
        <button type="button" aria-expanded="${i === 0 ? 'true' : 'false'}">${q}<i class="las ${i === 0 ? 'la-minus' : 'la-plus'}"></i></button>
        <p>${a}</p>
      </div>`).join('\n      ')}
    </div>
  </div>
</section>
`;

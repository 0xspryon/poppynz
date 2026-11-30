import { HEAD, TAIL, header, footer } from '../lib.mjs';
import { docs } from '../legal-content.mjs';

const TABS = [['privacy', 'Privacy Policy', '/privacy-policy'], ['terms', 'Terms of Service', '/terms-of-service'], ['agreement', 'Service Agreement', '/service-agreement']];
const FILES = { privacy: 'privacy-policy.html', terms: 'terms-of-service.html', agreement: 'service-agreement.html' };

const li = (it) => `<li><i class="las la-check"></i><span>${it}</span></li>`;

function page(key) {
  const d = docs[key];
  const sections = d.sections.map((s, i) => {
    const id = 's' + (s.n || i);
    const hasSubs = Array.isArray(s.sub);
    const paras = hasSubs || !s.items ? (s.p ?? []) : [];
    const tail = s.items && s.p ? s.p : [];
    return `<section id="${id}" class="legal-sec">
        <div class="head">
          ${s.n ? `<span class="num">${s.n}</span>` : ''}
          <h2>${s.h}</h2>
        </div>
        ${paras.map((p) => `<p>${p}</p>`).join('\n        ')}
        ${hasSubs ? s.sub.map((sub) => `<div class="legal-sub">
          <h3>${sub.h}</h3>
          <ul>${sub.items.map(li).join('')}</ul>
        </div>`).join('\n        ') : ''}
        ${s.items ? `<ul>${s.items.map(li).join('')}</ul>` : ''}
        ${tail.map((p) => `<p class="tail">${p}</p>`).join('\n        ')}
      </section>`;
  });
  const toc = d.sections.map((s, i) => `<a href="#s${s.n || i}"><span>${s.n}</span>${s.h}</a>`);

  const html = HEAD(`${d.title} — Poppynz`) + header('') + `
<section data-section="Legal hero" class="navy">
  <div class="wrap" style="padding:clamp(48px,6vw,72px) clamp(24px,5vw,96px);display:flex;flex-direction:column;gap:18px;animation:rise .6s cubic-bezier(.2,.8,.2,1) both">
    <nav class="legal-tabs">
      ${TABS.map(([k, label, href]) => `<a href="${href}"${k === key ? ' class="on"' : ''}>${label}</a>`).join('\n      ')}
    </nav>
    <p class="eyebrow-light"><span class="dash-still"></span>${d.kicker}</p>
    <h1 style="font:800 clamp(36px,4.4vw,56px)/1.05 'Hanken Grotesk';letter-spacing:-.02em;color:#fff">${d.title}</h1>
    <p style="font:400 17px/1.6 'Inter';color:#B9C6E8;max-width:760px">${d.intro}</p>
    <p class="note-light"><i class="las la-calendar" style="font-size:16px"></i>${d.updated}</p>
  </div>
</section>

<section data-section="Legal body" class="legal-body">
  <aside class="legal-toc">
    <span class="label" style="margin-bottom:6px">On this page</span>
    ${toc.join('\n    ')}
  </aside>
  <article class="legal-article">
    ${sections.join('\n    ')}
    <div class="legal-contact">
      <p>Questions about this document? We’re happy to help.</p>
      <a href="mailto:service@poppynz.com"><i class="las la-envelope"></i>service@poppynz.com</a>
    </div>
  </article>
</section>

` + footer() + TAIL;
  return { file: FILES[key], html };
}

export default Object.keys(FILES).map(page);

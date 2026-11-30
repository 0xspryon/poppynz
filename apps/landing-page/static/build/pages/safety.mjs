import { HEAD, TAIL, header, footer, deco, photo } from '../lib.mjs';

const statusRows = [
  ['la-id-card', 'Government ID', 'Verified', 'chip-ok'],
  ['la-user-shield', 'Vulnerable Sector Check', 'Clear', 'chip-ok'],
  ['la-file-alt', 'Enhanced record check', 'Clear · Credibled', 'chip-ok'],
  ['la-first-aid', 'First Aid / CPR', 'Verified', 'chip-ok'],
  ['la-graduation-cap', 'ECE', 'Optional', 'chip-info'],
];
// [icon, kind, chip class, title, what, why, illustration]
const checks = [
  ['la-id-card', 'Required', 'chip-req', 'Government photo ID', 'A passport, driver’s licence or provincial photo card, matched to the helper’s face and legal name.', 'So the person on the profile is the person at your door, and so every other check is tied to a real identity.', 'verified-profile.svg'],
  ['la-user-shield', 'Required', 'chip-req', 'Vulnerable Sector Check', 'A police check specifically for people who will work with children or vulnerable adults. It includes records a standard check does not.', 'Childcare and elderly check-ins are exactly the roles this check was designed for.', 'approved.svg'],
  ['la-file-alt', 'Required', 'chip-req', 'Enhanced criminal record check', 'A national criminal record search, fetched securely through our partner Credibled.', 'It covers what the Vulnerable Sector Check doesn’t and gives the admin a complete picture.', 'certificate.svg'],
  ['la-first-aid', 'Optional', 'chip-info', 'First Aid / CPR', 'A current certificate from a recognised provider, verified by an admin.', 'Shown as a tag on the profile so families can choose helpers who hold it.', 'first-aid.svg'],
  ['la-graduation-cap', 'Optional', 'chip-info', 'Early Childhood Educator (ECE)', 'A diploma or provincial registration in early childhood education.', 'Useful for families seeking structured childcare or tutoring for younger children.', 'ece.svg'],
  ['la-hand-holding-heart', 'Optional', 'chip-info', 'Personal Support Worker (PSW)', 'A PSW certificate from a recognised program.', 'Relevant for elderly check-ins and families caring for an older relative.', 'psw.svg'],
];
const credibled = [
  'Requested by the helper from inside Poppynz, no station visit for the record check',
  'Consent is given by the helper each time; nothing is fetched without it',
  'Results are seen by a Poppynz admin only, never by families',
  'Credibled’s own privacy policy applies to their processing; ours applies to everything else',
];
const review = [
  ['01', 'Documents arrive', 'ID, checks and any credentials land in the admin queue.'],
  ['02', 'Match and read', 'The admin confirms names and photos match, and reads each result in full.'],
  ['03', 'Ask if unclear', 'Anything ambiguous goes back to the helper as a question, not a rejection.'],
  ['04', 'Approve, or not', 'Only an admin can set the Vetted badge. Approvals are logged with who reviewed and when.'],
];
const data = [
  ['la-lock', 'End-to-end encrypted messaging', 'Conversations between families and helpers are encrypted in transit and at rest.'],
  ['la-balance-scale', 'PIPEDA-compliant', 'We follow Canada’s federal privacy law: collect only what we need, say why, and let you access or delete it.'],
  ['la-envelope-open-text', 'Passwordless sign-in', 'A magic link by email. No password to reuse, leak or forget.'],
  ['la-eye-slash', 'Check results stay private', 'Background-check documents are visible to admins only. Families see the Vetted badge and credential tags, never the files.'],
];
const never = [
  'Approve a helper without a human admin reviewing their file',
  'Show a family the contents of a background check',
  'Sell or share your personal data with advertisers',
  'Let an unverified family message a helper',
  'Publish ratings or reviews we haven’t collected, the product has none yet, so you won’t see any',
  'Change the rate on a signed agreement',
];

const html = HEAD('Safety &amp; trust — Poppynz') + header('safety') + `
<section data-section="Hero" style="position:relative;padding:clamp(48px,7vw,88px) clamp(24px,5vw,96px);max-width:1920px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:clamp(32px,5vw,64px);align-items:center">
${deco()}
  <div class="hero-copy" style="gap:24px">
    <p class="eyebrow"><span class="dash"></span>Safety &amp; trust</p>
    <h1 style="font:800 clamp(38px,4.6vw,60px)/1.05 'Hanken Grotesk';letter-spacing:-.02em;color:#1A3375;text-wrap:balance">Your Safety Is Our Priority</h1>
    <p style="font:400 clamp(16px,1.4vw,19px)/1.6 'Inter';color:#444650;max-width:560px">We prioritize safety and trust for everyone on Poppynz, with rigorous background checks for all Mom Helpers and verification for every family. Here’s exactly what we check, explained in plain language.</p>
    <div style="display:flex;flex-wrap:wrap;gap:10px">
      <a href="#helpers" class="pill-nav">Helper Verification</a>
      <a href="#families" class="pill-nav">Family verification</a>
      <a href="#admin" class="pill-nav">Human review</a>
      <a href="#data" class="pill-nav">Your Privacy</a>
      <a href="#never" class="pill-nav">Our Promise to You</a>
    </div>
  </div>
  <div style="display:flex;justify-content:center">
    <div class="shadow-deep" style="width:min(100%,420px);display:flex;flex-direction:column;gap:14px;padding:24px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2">
      <div style="display:flex;justify-content:space-between;align-items:center"><span class="label">Verification status</span><span class="vetted"><i class="las la-check-circle"></i>Vetted</span></div>
      ${statusRows.map(([icon, label, status, cls]) => `<div class="row-item" style="background:#F7F9FF"><span class="lbl"><i class="las ${icon}"></i>${label}</span><span class="chip ${cls}" style="white-space:nowrap">${status}</span></div>`).join('\n      ')}
      <p style="font:400 13px/1.5 'Inter';color:#444650">Reviewed by a Poppynz admin · 14 Sept 2026</p>
    </div>
  </div>
</section>

<section id="helpers" data-section="Helper checks" class="band">
  <div class="sec wrap stack-40">
    <div class="stack-16" style="max-width:760px">
      <p class="eyebrow">Helper Verification</p>
      <h2 class="h2">Every Mom Helper Is Background-Checked</h2>
    </div>
    <div class="grid-cards">
      ${checks.map(([icon, kind, cls, title, what, why, art], i) => `<div class="card${art ? ` art-card ${i % 2 ? 'tint-pink' : 'tint-blue'}` : ''}">
        <div style="display:flex;justify-content:space-between;align-items:center">${art ? '' : `<span class="bubble bubble-tint"><i class="las ${icon}"></i></span>`}<span class="chip ${cls}">${kind}</span></div>
        <h3 class="h3">${title}</h3>
        <p class="body-15"><strong style="color:#001E30">What it is.</strong> ${what}</p>
        <p class="body-15"><strong style="color:#001E30">Why we ask.</strong> ${why}</p>${art ? `
        <img class="art" src="/assets/illustrations/${art}" alt="" loading="lazy">` : ''}
      </div>`).join('\n      ')}
    </div>
  </div>
</section>

<section data-section="Credibled" class="sec wrap">
  <div class="grid-2" style="padding:clamp(28px,4vw,48px);border-radius:14px;background:#FDEBE0;border:1.5px solid #F5C9A8">
    <div style="display:flex;flex-direction:column;gap:18px">
      <div style="display:flex;align-items:center;gap:10px"><span style="width:12px;height:12px;border-radius:999px;background:#F26E21"></span><p class="eyebrow-dark">Our background-check partner</p></div>
      <h2 class="h2-sm">Record checks are fetched through Credibled.</h2>
      <p class="lead">Credibled is a Canadian background-screening provider. When a helper requests their checks from inside Poppynz, Credibled runs the enhanced criminal record check and coordinates the Vulnerable Sector Check with the relevant police service. The result is returned to a Poppynz admin, never posted to a profile, never shown to families.</p>
    </div>
    <ul style="display:flex;flex-direction:column;gap:12px">
      ${credibled.map((k) => `<li style="display:flex;gap:14px;align-items:flex-start;padding:16px 18px;border-radius:8px;background:#fff;border:1.5px solid #F5C9A8"><i class="las la-check" style="color:#F26E21;font-size:20px;margin-top:1px"></i><span style="font:400 15px/1.5 'Inter'">${k}</span></li>`).join('\n      ')}
    </ul>
  </div>
</section>

<section id="admin" data-section="Human review" class="navy">
  <div class="sec wrap grid-2">
    <div class="stack-20">
      <p class="eyebrow-light"><span class="dash"></span>Reviewed by Real People</p>
      <h2 class="h2-light">Every Approval Is Reviewed by a <span class="accent">Real Person</span></h2>
      <p class="lead-light" style="max-width:560px">Automated checks confirm that documents are real and match up. Then someone on our team reads the whole file. ID, checks, credentials, profile, and makes the call. If anything is unclear, we simply ask the helper first. The Vetted badge is only ever given by a person.</p>
      <p class="lead-light" style="max-width:560px">Referrals work the same way. A member can vouch for someone they know, which opens the door; it does not skip a single check.</p>
    </div>
    <ol style="display:flex;flex-direction:column;gap:12px">
      ${review.map(([n, title, body]) => `<li class="row-dark" style="align-items:flex-start"><span class="num-light" style="margin-top:3px">${n}</span><span style="display:flex;flex-direction:column;gap:4px"><span style="font:700 17px 'Hanken Grotesk';color:#fff">${title}</span><span style="font:400 15px/1.5 'Inter';color:#B9C6E8">${body}</span></span></li>`).join('\n      ')}
    </ol>
  </div>
</section>

<section id="families" data-section="Two-way verification" class="sec wrap grid-2">
  <div class="card-shadow" style="height:clamp(300px,36vw,480px);border-radius:14px;overflow:hidden">${photo({ src: 'https://images.unsplash.com/photo-1504151932400-72d4384f04b3?auto=format&fit=crop&w=1200&q=80', alt: 'Parent at the front door greeting a helper', credit: 'Photo by Picsea on Unsplash', href: 'https://unsplash.com/@picsea' })}</div>
  <div class="stack-20">
    <p class="eyebrow">Verified Families</p>
    <h2 class="h2">Verified Families. We think helpers deserve that.</h2>
    <p class="lead">A helper is walking into someone’s home, often for the first time. So before a family can find or message anyone, we ask them to complete a short safety check, identity and a few household details. That way helpers only ever hear from verified families.</p>
    <ul class="checks checks-top">
      <li><i class="las la-check"></i>Identity confirmed with a government ID</li>
      <li><i class="las la-check"></i>Home address confirmed, it sets the distance helpers see</li>
      <li><i class="las la-check"></i>Household details: who’s at home, pets, anything a helper should know</li>
      <li><i class="las la-check"></i>Every agreement is signed in writing, by both sides, before the first session</li>
    </ul>
  </div>
</section>

<section id="data" data-section="Your data" class="band">
  <div class="sec wrap stack-40">
    <div class="stack-16" style="max-width:760px">
      <p class="eyebrow">Your Privacy</p>
      <h2 class="h2">Your Information Is Safe With Us</h2>
    </div>
    <div class="grid-cards">
      ${data.map(([icon, title, body]) => `<div class="card">
        <span class="bubble bubble-tint"><i class="las ${icon}"></i></span>
        <h3 class="h3">${title}</h3>
        <p class="body-15">${body}</p>
      </div>`).join('\n      ')}
    </div>
  </div>
</section>

<section id="never" data-section="What we never do" class="sec wrap" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:clamp(32px,5vw,64px);align-items:start">
  <div class="stack-16">
    <p class="eyebrow">Our Promise to You</p>
    <h2 class="h2" style="text-wrap:initial">Things We Will Never Do</h2>
  </div>
  <ul class="span-2" style="display:flex;flex-direction:column;gap:10px">
    ${never.map((n) => `<li style="display:flex;gap:14px;align-items:flex-start;padding:18px 20px;border-radius:8px;background:#fff;border:1.5px solid #D6E2F2"><i class="las la-times-circle" style="color:#BA1A1A;font-size:22px;flex:none"></i><span style="font:400 16px/1.5 'Inter'">${n}</span></li>`).join('\n    ')}
  </ul>
</section>

<section data-section="Final CTA" class="cta band-top">
  <div class="cta-inner" style="max-width:680px">
    <h2 class="h2-cta">Have Questions About Safety?</h2>
    <p>We’d love to hear from you. Reach our trust team at support@poppynz.com, or get started today.</p>
    <div class="btn-row-center">
      <a href="/app/auth/sign-up" class="btn-primary">Get started</a>
      <a href="mailto:support@poppynz.com" class="btn-outline">Contact the trust team</a>
    </div>
  </div>
</section>

` + footer() + TAIL;

export default { file: 'safety-and-trust.html', html };

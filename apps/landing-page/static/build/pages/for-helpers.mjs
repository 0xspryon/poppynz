import { HEAD, TAIL, header, footer, deco, video, faqSection } from '../lib.mjs';

// [illustration, title, body] — artwork from the original site
const why = [
  ['earnings.svg', 'Set Your Own Rates', 'Every service has its own hourly rate in CAD, chosen by you. Change it whenever you like.'],
  ['verified-profile.svg', 'Verified Families Only', 'Households complete a safety check before they can find or message you.'],
  ['certificate.svg', 'Clear Agreements', 'Hours, rate and scope go into a plain-language agreement before the first session.'],
  ['calendar.svg', 'Work Close to Home', 'Families find you by distance. Work in your own neighbourhood, on your own schedule.'],
];
const myServices = [['childcare', 'Childcare', '$28/hr'], ['tutoring', 'Tutoring (grades 1–6)', '$32/hr'], ['meal-preparation', 'Meal preparation', '$26/hr']];
const onboarding = [
  ['la-user-edit', 'You', 'chip-info', 'Complete Your Profile', 'Photo, bio, services and rates. Say what you do in your own words.'],
  ['la-file-upload', 'You', 'chip-info', 'Verify Your ID &amp; Background', 'Government ID, then request your Vulnerable Sector and record checks through Credibled.'],
  ['la-user-shield', 'Poppynz admin', 'chip-req', 'Poppynz Review', 'Someone on our team reads your full file. Every approval is reviewed by a person, never automated.'],
  ['la-check-circle', 'Approved', 'chip-ok', 'Get Certified &amp; Go Live', 'Your Vetted badge appears and verified families nearby can find you.'],
];
const majordomo = [
  ['01', 'Approved Mom Helper with a complete profile'],
  ['02', 'A sustained record of completed written agreements'],
  ['03', 'Verified credentials where relevant (First Aid, ECE, PSW)'],
  ['04', 'Poppynz Review of your history, then the Major-domo title'],
];
const faqs = [
  ['Do I need to be a mother to be a Mom Helper?', 'No. “Mom Helper” is the name for the role, not a requirement. Students, retirees, care workers and parents of any kind all help on Poppynz. You must be 18 or older.'],
  ['Who pays for the background check?', 'The record checks are requested through Credibled from inside the app; there is no Poppynz charge for the request. If Credibled or your province charges a processing fee, we tell you the amount before you start.'],
  ['How long does approval take?', 'Identity and credential review is usually quick. Vulnerable Sector Checks depend on your local police service and can take from a few days to several weeks. You can build your profile while you wait.'],
  ['Can I decline a family?', 'Yes, always. You choose who to reply to and which agreements to sign. Every family you hear from has completed a safety check.'],
  ['When and how do I get paid?', 'After each tracked session, at your agreed rate minus the 15% service fee, in CAD to your linked account.'],
  ['Can I be referred by someone already on Poppynz?', 'Yes. Members can vouch for you to join. A referral speeds up the introduction but the same checks and admin review still apply.'],
];

const html = HEAD('For helpers — Poppynz', `<style>
.svc-add{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;border-radius:8px;border:1.5px solid #1A3375;background:transparent;color:#1A3375;font:600 14px 'Inter';cursor:pointer}
.svc-add:hover{background:#ECF4FF}
.thumb{flex:none;display:flex;width:36px;height:36px;align-items:flex-end;justify-content:center;border-radius:999px;background:#E1F0FF;overflow:hidden}
.thumb img{display:block;width:30px;height:30px;object-fit:contain;object-position:bottom;margin-bottom:-2px}
</style>
`) + header('helpers') + `
<section data-section="Hero" style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));min-height:560px">
${deco()}
  <div class="hero-copy navy" style="justify-content:space-between;gap:28px;padding:clamp(40px,5vw,56px) clamp(24px,5vw,96px)">
    <div class="stack-24">
      <p class="eyebrow-light"><span class="dash"></span>Become a Mom Helper</p>
      <h1 style="font:700 clamp(38px,4.6vw,60px)/1.08 'Hanken Grotesk';letter-spacing:-.02em;color:#fff;text-wrap:balance">Earn Flexibly. <span class="accent">Support</span> Your Community.</h1>
      <p style="font:400 17px/1.65 'Inter';color:#B9C6E8;max-width:480px">Become a certified Mom Helper, set your own services and rates, work when and where you choose, and support families in your community, every one of them verified before they can message you.</p>
      <div class="btn-row">
        <a href="/app/auth/sign-up" class="btn-primary-15">Become a helper</a>
        <a href="#documents" class="btn-ghost-light">See what’s required</a>
      </div>
    </div>
    <blockquote style="display:flex;flex-direction:column;gap:14px;max-width:460px;padding-top:24px;border-top:1px solid rgba(255,255,255,.15)">
      <p style="font:500 italic 20px/1.5 'Hanken Grotesk';color:#ECF4FF">“I set my rate, I pick my hours, and I know every family I talk to has been checked. That changes how the first visit feels.”</p>
      <footer style="display:flex;align-items:center;gap:12px"><span class="avatar">P</span><span style="font:400 14px 'Inter';color:#B9C6E8">Priya, Mom Helper · Ottawa</span></footer>
    </blockquote>
  </div>
  <div style="min-height:320px">${video({ id: 'help-hero', poster: 'https://images.pexels.com/videos/5302510/pexels-photo-5302510.jpeg?auto=compress&w=1260', src: 'https://videos.pexels.com/video-files/5302510/5302510-hd_1920_1080_25fps.mp4', page: 'https://www.pexels.com/video/mom-helping-son-to-do-his-homework-5302510/', credit: 'Video: Tima Miroshnichenko / Pexels' })}</div>
</section>

<section data-section="Why join" class="sec wrap stack-40">
  <div class="stack-16" style="max-width:720px">
    <p class="eyebrow">Why Become a Mom Helper?</p>
    <h2 class="h2">Flexible Work That Fits Your Life</h2>
  </div>
  <div class="grid-cards-4">
    ${why.map(([art, title, body], i) => `<div class="card-white card-shadow art-card ${i % 2 ? 'tint-pink' : 'tint-blue'}">
      <h3 class="h3">${title}</h3>
      <p class="body-15">${body}</p>
      <img class="art" src="/assets/illustrations/${art}" alt="" loading="lazy">
    </div>`).join('\n    ')}
  </div>
</section>

<section data-section="Set your rates" class="band">
  <div class="sec wrap grid-2">
    <div class="stack-20">
      <p class="eyebrow">Your Services, Your Way</p>
      <h2 class="h2">Offer What You’re Great At</h2>
      <p class="lead">Childcare, tutoring, elderly check-ins, pet minding, meal prep, light housekeeping, yard help, small errands, each with its own hourly rate. Offer something else? Write it in your own words and price it.</p>
      <p class="lead">You can change your services and rates whenever you like. Any agreements you’ve already signed keep their original rate.</p>
    </div>
    <div style="width:min(100%,440px);justify-self:center;display:flex;flex-direction:column;gap:12px;padding:24px;border-radius:14px;background:#F7F9FF;border:1.5px solid #D6E2F2">
      <span class="label">Your services</span>
      ${myServices.map(([file, name, rate]) => `<div class="row-item"><span class="lbl"><span class="thumb"><img src="/assets/services/${file}.webp" alt="" loading="lazy"></span>${name}</span><span class="rate">${rate}</span></div>`).join('\n      ')}
      <div class="row-item" style="border-style:dashed;border-color:#C5C6D2"><span class="lbl" style="color:#444650"><i class="las la-pen"></i>Piano practice supervision</span><span class="rate" style="display:inline-block;background:transparent">$30/hr</span></div>
      <button type="button" class="svc-add"><i class="las la-plus"></i>Add a custom service</button>
    </div>
  </div>
</section>

<section id="documents" data-section="Onboarding" class="sec wrap stack-40">
  <div class="stack-16" style="max-width:720px">
    <p class="eyebrow">Getting Started</p>
    <h2 class="h2">Becoming a Certified Mom Helper Is Simple</h2>
  </div>
  <ol class="grid-cards">
    ${onboarding.map(([icon, chip, chipCls, title, body]) => `<li class="card-white">
      <span style="display:flex;justify-content:space-between;align-items:center"><span class="bubble bubble-tint"><i class="las ${icon}"></i></span><span class="chip ${chipCls}">${chip}</span></span>
      <h3 class="h3">${title}</h3>
      <p class="body-15">${body}</p>
    </li>`).join('\n    ')}
  </ol>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:20px">
    <div class="card-shadow stack-16" style="padding:28px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2">
      <div style="display:flex;align-items:center;gap:10px"><span class="chip chip-req">Required</span><h3 style="font:700 22px 'Hanken Grotesk';letter-spacing:-.01em;color:#1A3375">Every helper</h3></div>
      <ul class="checks checks-top">
        <li><i class="las la-check"></i><span><strong>Government photo ID</strong>, passport, driver’s licence or provincial card. You must be 18+.</span></li>
        <li><i class="las la-check"></i><span><strong>Vulnerable Sector Check</strong>, the police check required for working with children and vulnerable adults.</span></li>
        <li><i class="las la-check"></i><span><strong>Enhanced criminal record check</strong>, requested through Credibled from inside the app; you don’t need to visit a station.</span></li>
      </ul>
      <div class="credibled"><span class="dot"></span><span>Checks are fetched securely via our partner <strong>Credibled</strong>. Results go to a Poppynz admin, not to families.</span></div>
    </div>
    <div class="card-shadow stack-16" style="padding:28px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2">
      <div style="display:flex;align-items:center;gap:10px"><span class="chip chip-info">Optional</span><h3 style="font:700 22px 'Hanken Grotesk';letter-spacing:-.01em;color:#1A3375">Shown on your profile</h3></div>
      <ul class="checks checks-top">
        <li><i class="las la-plus plus"></i><span><strong>First Aid / CPR</strong>, current certificate from a recognised provider.</span></li>
        <li><i class="las la-plus plus"></i><span><strong>Early Childhood Educator (ECE)</strong>, diploma or registration.</span></li>
        <li><i class="las la-plus plus"></i><span><strong>Personal Support Worker (PSW)</strong>, certificate, useful for elderly check-ins.</span></li>
      </ul>
      <p class="muted-14" style="margin-top:auto">Credentials are verified by an admin and appear as tags on your profile. They’re not required to be approved.</p>
    </div>
  </div>
</section>

<section data-section="Earnings" class="band">
  <div class="sec wrap grid-2">
    <div class="stack-20">
      <p class="eyebrow">Your Earnings</p>
      <h2 class="h2">Keep 85% of Everything You Earn</h2>
      <p class="lead">The 15% service fee covers payments, written agreements, session tracking, messaging and support. No sign-up fee, no monthly fee, no charge for the background check request. Payouts in CAD after each tracked session.</p>
      <a href="#" class="link-arrow">Full pricing for both sides <i class="las la-arrow-right"></i></a>
    </div>
    <div style="display:flex;flex-direction:column;padding:28px;border-radius:14px;background:#F7F9FF;border:1.5px solid #D6E2F2;max-width:460px;width:100%;justify-self:center">
      <span class="label" style="margin-bottom:16px">Example · 3 hours of childcare</span>
      <div class="price-row"><span>Your rate · $28/hr × 3</span><b>$84.00</b></div>
      <div class="price-row"><span>Poppynz service fee · 15%</span><b>− $12.60</b></div>
      <div class="price-total"><span>You receive</span><span class="big">$71.40 <span class="cur">CAD</span></span></div>
    </div>
  </div>
</section>

<section data-section="Major-domo" class="sec wrap">
  <div class="grid-2 navy shadow-deep" style="position:relative;overflow:hidden;padding:clamp(32px,5vw,64px);border-radius:14px">
    <div class="stack-20" style="align-self:stretch">
      <p class="eyebrow-light"><span class="dash"></span>Grow With Poppynz</p>
      <h2 class="h2-light">Become a <span class="accent">Major-domo</span></h2>
      <p class="lead-light" style="max-width:560px">Major-domo marks helpers with a sustained record on Poppynz, completed agreements, verified credentials, and a clean review history. It shows on your profile and tells families they’re talking to someone with a track record here.</p>
      <img class="art-free" src="/assets/illustrations/work-anywhere.svg" width="176" height="165" alt="" loading="lazy">
    </div>
    <ul style="display:flex;flex-direction:column;gap:12px">
      ${majordomo.map(([n, text]) => `<li class="row-dark"><span class="num-light">${n}</span><span style="font:400 16px 'Inter';color:#fff">${text}</span></li>`).join('\n      ')}
    </ul>
  </div>
</section>

${faqSection({ note: 'Something missing? <a href="#" style="font-weight:600">Ask support</a>.', faqs })}
<section data-section="Final CTA" class="cta" style="border-top:1.5px solid #D6E2F2">
  <div class="cta-inner" style="max-width:680px">
    <h2 class="h2-cta">Ready to Become a Mom Helper?</h2>
    <p>Join Poppynz today, build your profile, and start supporting families in your community.</p>
    <a href="/app/auth/sign-up" class="btn-primary">Become a helper</a>
  </div>
</section>

` + footer() + TAIL;

export default { file: 'for-helpers.html', html };

import { HEAD, TAIL, header, footer, deco, photo, video, faqSection } from '../lib.mjs';

// [illustration, title, body] — artwork from the original site
const benefits = [
  ['shield-family.webp', 'Verified Before You Meet', 'Government ID, Vulnerable Sector Check and an enhanced criminal record check, reviewed by a human admin.'],
  ['search.webp', 'Right in Your Neighbourhood', 'We sort by distance, so your helper is usually a few streets away rather than across the city.'],
  ['earnings.svg', 'Transparent Rates', 'Every service on a profile has its hourly rate right next to it, in CAD. No quotes to chase, no bidding.'],
  ['certificate.svg', 'Clear Agreements', 'Hours, rate and expectations go into a simple written agreement before anyone comes over.'],
];
const profileFields = [
  ['Name and photo', 'first name and last initial, a real photo'],
  ['Bio', 'in the helper’s own words'],
  ['Services with hourly rates', 'each one priced separately in CAD'],
  ['Vetted badge', 'only shown after admin approval'],
  ['Credentials', 'First Aid, ECE, PSW when held'],
  ['Distance', 'from your home, in kilometres'],
];
const rates = [['Childcare', '$28/hr'], ['Tutoring (grades 1–6)', '$32/hr'], ['Meal preparation', '$26/hr']];
const safety = [
  ['01', 'Identity confirmed', 'A government photo ID is matched to the person and the profile.'],
  ['02', 'Records checked', 'Vulnerable Sector Check and enhanced criminal record check, fetched through Credibled.'],
  ['03', 'Credentials verified', 'First Aid, ECE or PSW certificates are checked when a helper lists them.'],
  ['04', 'A human approves', 'A Poppynz admin reviews the full file. Only then does the Vetted badge appear.'],
];
const faqs = [
  ['Who are Mom Helpers?', 'Local people, often parents, students, retired educators or care workers, who offer everyday help in their own neighbourhood. Every one has passed identity and background checks and been approved by a Poppynz admin before appearing in search.'],
  ['Why do I have to complete a safety check too?', 'Helpers walk into your home. A short family verification means they only ever hear from real, verified households, it’s what makes trust run both ways.'],
  ['How do I pay?', 'Sessions are tracked in the app and billed at the helper’s hourly rate plus a 5% service fee, in CAD. There are no subscriptions or minimums.'],
  ['What does the written agreement cover?', 'Hours, rate, what the work includes, and what happens if a session runs long or is cancelled. It’s plain language and signed inside Poppynz before the first session.'],
  ['Can I hire the same helper regularly?', 'Yes. Most families do. You can set up recurring sessions with a helper you already have an agreement with.'],
  ['What if something goes wrong?', 'Message support from inside the app, a person replies. Every session, message and agreement is logged, so there is a clear record to work from.'],
];

const html = HEAD('For families — Poppynz') + header('families') + `
<section data-section="Hero" style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:clamp(32px,5vw,64px);padding:clamp(48px,7vw,80px) clamp(24px,5vw,96px);align-items:center;max-width:1920px;margin:0 auto">
${deco()}
  <div class="hero-copy" style="gap:24px">
    <p class="eyebrow"><span class="dash"></span>For families</p>
    <h1 style="font:800 clamp(38px,4.6vw,60px)/1.05 'Hanken Grotesk';letter-spacing:-.02em;color:#1A3375;text-wrap:balance">Reliable Help. When You Need It.</h1>
    <p style="font:400 clamp(16px,1.4vw,19px)/1.6 'Inter';color:#444650;max-width:540px">Childcare, tutoring, meal prep, elderly check-ins and more, find a certified Mom Helper in your area, agree on a rate together, and enjoy secure payment after each session.</p>
    <div class="btn-row">
      <a href="/app/auth/sign-up" class="btn-primary-15">Find a helper</a>
      <a href="#how" class="btn-outline-14">See how it works</a>
    </div>
    <p class="trust"><i class="las la-shield-alt"></i>Background-checked helpers · Human-reviewed approvals · PIPEDA-compliant</p>
  </div>
  <div style="height:clamp(320px,42vw,560px);border-radius:14px;overflow:hidden;box-shadow:0 28px 60px -30px rgba(0,29,90,.4)">${video({ id: 'fam-hero', poster: 'https://images.pexels.com/videos/4499352/pexels-photo-4499352.jpeg?auto=compress&w=1260', src: 'https://videos.pexels.com/video-files/4499352/4499352-hd_1920_1080_25fps.mp4', page: 'https://www.pexels.com/video/mother-helping-her-son-on-his-homework-4499352/', credit: 'Video: Julia M Cameron / Pexels' })}</div>
</section>

<section id="how" data-section="Benefits" class="band">
  <div class="sec wrap stack-40">
    <div class="stack-16" style="max-width:720px">
      <p class="eyebrow">Why Families Love Poppynz</p>
      <h2 class="h2">Everything You Need for Peace of Mind</h2>
    </div>
    <div class="grid-cards-4">
      ${benefits.map(([art, title, body], i) => `<div class="card art-card ${i % 2 ? 'tint-pink' : 'tint-blue'}">
        <h3 class="h3">${title}</h3>
        <p class="body-15">${body}</p>
        <img class="art" src="/assets/illustrations/${art}" alt="" loading="lazy">
      </div>`).join('\n      ')}
    </div>
  </div>
</section>

<section data-section="Helper profile" class="sec wrap grid-2-400">
  <div class="stack-20">
    <p class="eyebrow">Meet Your Helper</p>
    <h2 class="h2">Everything You Need to Choose With Confidence</h2>
    <p class="lead">Every helper profile shows the same things, in the same order. You won’t see star ratings yet, we’d rather show you a real bio and real checks than a number.</p>
    <ul class="checks checks-top">
      ${profileFields.map(([k, v]) => `<li><i class="las la-check"></i><span><strong>${k}</strong>, ${v}</span></li>`).join('\n      ')}
    </ul>
  </div>
  <div style="display:flex;justify-content:center">
    <div class="shadow-deep" style="width:min(100%,420px);display:flex;flex-direction:column;gap:18px;padding:24px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2">
      <div style="display:flex;gap:16px;align-items:center">
        <div style="width:72px;height:72px;border-radius:999px;overflow:hidden;flex:none">${photo({ shape: 'circle', hideCredit: true, src: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=300&q=80', alt: 'Maria', credit: 'Photo by Christopher Campbell on Unsplash', href: 'https://unsplash.com/@chrisjoelcampbell' })}</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span style="font:700 22px 'Hanken Grotesk';letter-spacing:-.01em;color:#001E30">Maria O. <i class="las la-hand-peace" style="display:inline-block;font-size:20px;color:#37B5FF;transform-origin:70% 90%;animation:wave 3s ease-in-out infinite"></i></span><span class="vetted"><i class="las la-check-circle"></i>Vetted</span></div>
          <span style="display:flex;align-items:center;gap:6px;font:400 14px 'Inter';color:#444650"><i class="las la-map-marker" style="color:#005782"></i>1.2 km away · Port Credit, Mississauga</span>
        </div>
      </div>
      <p style="font:400 15px/1.6 'Inter';color:#444650">ECE-trained, eight years with toddlers and school-age kids. I like a calm after-school routine: snack, homework, outside if it isn’t pouring.</p>
      <div style="display:flex;flex-direction:column;gap:8px">
        <span class="label">Services</span>
        ${rates.map(([s, p]) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-radius:8px;background:#F7F9FF;border:1.5px solid #D6E2F2;font:500 15px 'Inter'"><span>${s}</span><span style="font:700 15px 'Hanken Grotesk';color:#1A3375">${p}</span></div>`).join('\n        ')}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip chip-info">First Aid</span><span class="chip chip-info">ECE</span><span class="chip chip-info">Vulnerable Sector Check</span></div>
      <a href="/app/auth/sign-up" class="btn-primary-15" style="display:flex;justify-content:center;padding:12px;font:600 15px 'Inter'">Message Maria</a>
    </div>
  </div>
</section>

<section data-section="Safety in depth" class="navy">
  <div class="sec wrap stack-40">
    <div class="stack-16" style="max-width:760px">
      <p class="eyebrow-light"><span class="dash"></span>Safety First</p>
      <h2 class="h2-light">Every Helper Passes <span class="accent">Four Steps</span> Before You Meet Them</h2>
    </div>
    <ol class="grid-cards">
      ${safety.map(([n, title, body]) => `<li class="card-dark">
        <span class="num-light">${n}</span>
        <h3 style="font:700 20px 'Hanken Grotesk';letter-spacing:-.01em;color:#fff">${title}</h3>
        <p style="font:400 15px/1.55 'Inter';color:#B9C6E8">${body}</p>
      </li>`).join('\n      ')}
    </ol>
    <div style="display:flex;flex-wrap:wrap;gap:16px;align-items:center;justify-content:space-between">
      <p class="note-light" style="font-size:14px"><i class="las la-lock" style="font-size:16px"></i>Record checks via our partner Credibled · PIPEDA-compliant · End-to-end encrypted messaging</p>
      <a href="/safety-and-trust" class="btn-ghost-light-15" style="padding:12px 20px">Read every check in plain language <i class="las la-arrow-right"></i></a>
    </div>
  </div>
</section>

<section data-section="Fee" class="sec wrap grid-2">
  <div class="stack-20">
    <p class="eyebrow">Simple, Transparent Pricing</p>
    <h2 class="h2">The Helper’s Rate, Plus 5%. That’s It!</h2>
    <p class="lead">There’s no subscription, booking fee or minimum. Helpers set their own hourly rate in CAD, and we add a 5% service fee that covers payments, agreements and support. You’ll always see the total before agreeing to anything.</p>
    <a href="#" class="link-arrow">Full pricing for both sides <i class="las la-arrow-right"></i></a>
  </div>
  <div class="card-shadow" style="display:flex;flex-direction:column;gap:0;padding:28px;border-radius:14px;background:#fff;border:1.5px solid #D6E2F2;max-width:460px;width:100%;justify-self:center">
    <span class="label" style="margin-bottom:16px">Example · 3 hours of childcare</span>
    <div class="price-row"><span>Maria’s rate · $28/hr × 3</span><b>$84.00</b></div>
    <div class="price-row"><span>Poppynz service fee · 5%</span><b>$4.20</b></div>
    <div class="price-total"><span>You pay</span><span class="big">$88.20 <span class="cur">CAD</span></span></div>
  </div>
</section>

${faqSection({ note: 'Something missing? <a href="#" style="font-weight:600">Ask support</a>, a person replies.', faqs })}
<section data-section="Final CTA" class="cta" style="border-top:1.5px solid #D6E2F2">
  <div class="cta-inner" style="max-width:680px">
    <h2 class="h2-cta">Ready to Find Your Perfect Helper?</h2>
    <p>Join Poppynz today and discover certified Mom Helpers in your area.</p>
    <a href="/app/auth/sign-up" class="btn-primary">Find a helper</a>
  </div>
</section>

` + footer() + TAIL;

export default { file: 'for-families.html', html };

import { HEAD, TAIL, header, footer, deco, photo, video } from '../lib.mjs';

const steps = [
  ['01', 'la-clipboard-list', 'Create Your Account', 'Sign up as a family with a magic link and tell us about your household and care needs. A quick safety check lets helpers know you’re verified too.'],
  ['02', 'la-map-marked-alt', 'Find Your Perfect Helper', 'Browse profiles of verified Mom Helpers in your area, photo, bio, services with hourly rates, distance, and the Vetted badge.'],
  ['03', 'la-file-signature', 'Schedule Your Service', 'Connect with your helper, book on-demand or regular help, and put the details into a simple written agreement.'],
  ['04', 'la-stopwatch', 'Simple Payment', 'Enjoy secure, automated payments after each session based on the helper’s rate, plus a 5% service fee. That’s it!'],
];
const services = [
  // [file, width, height, name, description] — illustrations from the original site, see site/assets/services
  ['childcare', 400, 396, 'Childcare', 'Quality care for your children in your home, tailored to their age and interests.'],
  ['tutoring', 400, 400, 'Tutoring', 'Academic support and homework help for students of all ages.'],
  ['elderly-check-in', 326, 400, 'Elderly check-in', 'Compassionate check-ins for elderly family members, for peace of mind.'],
  ['pet-minding', 400, 360, 'Pet minding', 'Caring attention for your furry family members, feeding, walking, and playtime.'],
  ['meal-preparation', 390, 400, 'Meal preparation', 'Nutritious meals prepared fresh in your kitchen, to your family’s tastes.'],
  ['light-housekeeping', 211, 400, 'Light housekeeping', 'Keeping your living space tidy, from vacuuming to laundry and dishes.'],
  ['yard-help', 395, 400, 'Yard help', 'From weeding to light clean-ups, we keep your yard neat and tidy.'],
  ['packages', 400, 368, 'Small errands', 'Out when a delivery arrives? Helpers bring in packages, water plants, and take out the rubbish!'],
];
const quotes = [
  ['SJ', '-1.2deg', '“The daycare matching service helped us find a spot within a week after months of searching on our own. Worth every penny!”', 'Sarah Johnson · Working Mom'],
  ['ER', '0.8deg', '“The daycare matching service helped us find a spot within a week after months of searching on our own. Worth every penny!”', 'Emma Rodriguez · Parent of Three'],
  ['MC', '-0.6deg', '“The meal prep service has been a game-changer for our busy household. I can finally enjoy quality time with my kids without stressing about dinner.”', 'Michael Chen · Single Dad'],
];
const cities = ['Mississauga', 'Toronto', 'Ottawa', 'Calgary', 'Vancouver'];

const html = HEAD('Poppynz — Your Family’s Perfect Helper', `<style>
.hero-card{display:flex;flex-direction:column;gap:14px;padding:22px;border-radius:12px;background:#fff;border:1.5px solid #D6E2F2;box-shadow:0 1px 3px rgba(0,29,90,.06),0 8px 24px -12px rgba(0,29,90,.12)}
.hero-card.l:hover{border-color:#37B5FF;background:#ECF4FF;transform:translateY(-4px) rotate(-0.8deg)}
.hero-card.r:hover{border-color:#1A3375;background:#ECF4FF;transform:translateY(-4px) rotate(0.8deg)}
.hero-card .t{font:700 18px 'Hanken Grotesk';color:#1A3375}
.hero-card .d{font:400 14px/1.5 'Inter';color:#444650}
.hero-card .go{display:inline-flex;align-self:flex-start;align-items:center;gap:8px;padding:10px 18px;color:#fff;font:600 14px 'Inter'}
.hero-card .go i{display:inline-block;animation:bob 2.4s ease-in-out infinite}
.step{display:flex;flex-direction:column;gap:14px;padding:28px;border-radius:8px;border:1.5px solid #D6E2F2;background:#F7F9FF}
.step:hover{border-color:#8FCDFF;background:#ECF4FF;transform:translateY(-4px) rotate(-0.6deg)}
.step .top{display:flex;justify-content:space-between;align-items:center}
.step .n{font:700 13px 'Inter';letter-spacing:.08em;color:#005782;display:inline-block;transform:rotate(6deg)}
.svc{position:relative;display:flex;flex-direction:column;gap:10px;min-height:320px;padding:24px 24px 0;border-radius:12px;border:1.5px solid #CBE6FF;background:#E1F0FF;overflow:hidden}
.svc.pink{background:#FCE3F4;border-color:#F5C9E4}
.svc:hover{border-color:#8FCDFF;transform:translateY(-4px) rotate(0.6deg)}
.svc.pink:hover{border-color:#EA42B9}
.svc:nth-child(even):hover{transform:translateY(-4px) rotate(-0.6deg)}
.svc .t{font:700 21px 'Hanken Grotesk';letter-spacing:-.01em;color:#1A3375}
.svc .d{font:400 14px/1.5 'Inter';color:#444650;max-width:30ch}
.svc .art{display:block;align-self:flex-end;margin:auto -4px -6px 0;height:160px;width:auto;object-fit:contain;filter:drop-shadow(0 6px 10px rgba(0,29,90,.12));transition:transform .35s cubic-bezier(.34,1.56,.64,1)}
.svc:hover .art{transform:translateY(-4px) scale(1.06) rotate(-1deg)}
.quote{display:flex;flex-direction:column;gap:20px;padding:32px;border-radius:8px;background:#fff;border:1.5px solid #D6E2F2;box-shadow:0 1px 3px rgba(0,29,90,.06),0 8px 24px -12px rgba(0,29,90,.12);transition:transform .3s}
.quote:hover{transform:rotate(0) translateY(-4px)!important}
.quote blockquote{font:500 italic 22px/1.45 'Hanken Grotesk';color:#1A3375}
.quote figcaption{display:flex;align-items:center;gap:12px;margin-top:auto}
.quote figcaption span:last-child{font:400 14px 'Inter';color:#444650}
.city{display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;background:#E1F0FF;font:500 14px 'Inter';color:#1A3375;transition:transform .25s cubic-bezier(.34,1.56,.64,1),background .2s}
.city:hover{transform:translateY(-3px) rotate(-2deg)}
.city i{color:#005782}
.float-card{position:absolute;right:16px;top:24px;display:flex;align-items:center;gap:12px;padding:12px 14px;background:#fff;border:1.5px solid #D6E2F2;border-radius:8px;box-shadow:0 1px 3px rgba(0,29,90,.06),0 8px 24px -12px rgba(0,29,90,.12);pointer-events:none;animation:float 5s ease-in-out infinite}
</style>
`) + header('') + `
<section data-section="Hero" style="position:relative;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,460px),1fr));gap:clamp(32px,5vw,64px);padding:clamp(48px,7vw,80px) clamp(24px,5vw,96px);align-items:center;max-width:1920px;margin:0 auto">
${deco()}
  <div class="hero-copy" style="gap:28px">
    <p class="eyebrow"><span class="dash"></span>On-demand Family Support</p>
    <h1 style="font:800 clamp(38px,5vw,68px)/1.05 'Hanken Grotesk';letter-spacing:-.02em;color:#1A3375;text-wrap:balance">Your Family’s <span style="text-decoration:underline wavy #37B5FF;text-decoration-thickness:.06em;text-underline-offset:.14em">Perfect Helper</span></h1>
    <p style="font:400 clamp(16px,1.4vw,19px)/1.6 'Inter';color:#444650;max-width:540px">Connecting busy families with certified Mom Helpers for childcare, meal prep, housekeeping, and more, all background-verified and ready to lend a hand.</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px;max-width:580px">
      <a href="/app/auth/sign-up" class="hero-card l">
        <span class="bubble bubble-40"><i class="las la-search"></i></span>
        <span class="t">I need help</span>
        <span class="d">Browse verified Mom Helpers in your area and find the perfect fit for your family.</span>
        <span class="go" style="border-radius:999px;background:#37B5FF;box-shadow:0 10px 24px -10px rgba(55,181,255,.65)">Find a helper <i class="las la-arrow-right"></i></span>
      </a>
      <a href="/app/auth/sign-up" class="hero-card r">
        <span class="bubble bubble-40"><i class="las la-hand-holding-heart" style="display:inline-block;transform-origin:70% 90%;animation:wave 3s ease-in-out infinite"></i></span>
        <span class="t">I want to help</span>
        <span class="d">Set your own services and rates, and support families in your community.</span>
        <span class="go" style="border-radius:8px;background:#1A3375">Become a helper <i class="las la-arrow-right"></i></span>
      </a>
    </div>
    <p class="trust"><i class="las la-shield-alt"></i>Background-checked helpers · PIPEDA-compliant · End-to-end encrypted</p>
  </div>
  <div style="position:relative;height:clamp(320px,45vw,640px)">
    <div style="position:absolute;inset:0;border-radius:14px;overflow:hidden;box-shadow:0 28px 60px -30px rgba(0,29,90,.4)">${video({ id: 'home-hero', poster: 'https://images.pexels.com/videos/7102352/art-beads-beads-bracelets-building-blocks-7102352.jpeg?auto=compress&w=1260', src: 'https://videos.pexels.com/video-files/7102352/7102352-hd_1920_1080_30fps.mp4', page: 'https://www.pexels.com/video/mom-telling-story-to-her-child-7102352/', credit: 'Video: RDNE Stock project / Pexels' })}</div>
    <div class="float-card">
      <span style="display:flex;width:40px;height:40px;align-items:center;justify-content:center;border-radius:999px;background:#37B5FF;color:#fff;font:700 15px 'Inter'">M</span>
      <span style="display:flex;flex-direction:column;gap:3px"><span style="font:700 15px 'Hanken Grotesk';color:#001E30">Maria O.</span><span style="font:400 13px 'Inter';color:#444650">Childcare · $28/hr · 1.2 km</span></span>
      <span class="vetted" style="margin-left:8px"><i class="las la-check-circle"></i>Vetted</span>
    </div>
  </div>
</section>

<section data-section="How it works" class="band">
  <div class="wrap" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:clamp(32px,5vw,64px);padding:clamp(56px,8vw,96px) clamp(24px,5vw,96px);align-items:start">
    <div class="stack-16" style="max-width:420px">
      <p class="eyebrow">How It Works</p>
      <h2 class="h2">Getting Started Is Simple</h2>
      <p class="lead">Here’s how you can find the perfect Mom Helper for your family, no bidding, no surge pricing, just a clear hourly rate agreed in writing.</p>
    </div>
    <ol class="span-2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:20px">
      ${steps.map(([n, icon, title, body]) => `<li class="step">
        <span class="top"><span class="bubble"><i class="las ${icon}"></i></span><span class="n">${n}</span></span>
        <h3 class="h3">${title}</h3>
        <p class="body-15">${body}</p>
      </li>`).join('\n      ')}
    </ol>
  </div>
</section>

<section data-section="Two-way safety" class="sec wrap">
  <div class="stack-16" style="max-width:800px;margin-bottom:48px">
    <p class="eyebrow">Trusted Care, Both Ways</p>
    <h2 class="h2">Peace of mind for families, and dignity for helpers. Every Mom Helper is verified before you can find them, and every family is verified before helpers can find you.</h2>
  </div>
  <div class="grid-cards">
    <div class="panel">
      <span class="bubble bubble-48"><i class="las la-id-card"></i></span>
      <h3 class="h3-lg">Verified Helpers</h3>
      <ul class="checks">
        <li><i class="las la-check"></i>Government photo ID</li>
        <li><i class="las la-check"></i>Vulnerable Sector Check</li>
        <li><i class="las la-check"></i>Enhanced criminal record check</li>
        <li><i class="las la-plus plus"></i>Optional: First Aid, ECE, PSW credentials</li>
      </ul>
      <div class="credibled"><span class="dot"></span><span>Record checks fetched through our partner <strong>Credibled</strong></span></div>
    </div>
    <div class="panel-navy">
      <span class="bubble-light"><i class="las la-user-shield"></i></span>
      <h3 class="h3-lg" style="color:#fff">Reviewed by Real People</h3>
      <p style="font:400 15px/1.6 'Inter';color:#B9C6E8">Before a helper appears in search, a member of the Poppynz team personally reviews their documents. Automated checks help us along, but a real person makes the call.</p>
      <p style="font:400 15px/1.6 'Inter';color:#B9C6E8">Know someone who’d make a great Mom Helper? Members can refer them, and referrals go through the very same review.</p>
      <p class="note-light" style="margin-top:auto"><i class="las la-lock" style="font-size:16px"></i>PIPEDA-compliant · End-to-end encrypted messaging</p>
    </div>
    <div class="panel">
      <span class="bubble bubble-48"><i class="las la-home"></i></span>
      <h3 class="h3-lg">Verified Families</h3>
      <p style="font:400 15px/1.6 'Inter';color:#444650">Before a helper can see your profile, you’ll complete a short safety check. That way, helpers only ever hear from verified families.</p>
      <a href="/safety-and-trust" class="link-arrow" style="margin-top:auto">Learn about our safety checks <i class="las la-arrow-right"></i></a>
    </div>
  </div>
</section>

<section data-section="Services" class="band">
  <div class="sec wrap">
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:end;gap:24px 40px;margin-bottom:40px">
      <div class="stack-16" style="max-width:620px">
        <p class="eyebrow">What We Offer</p>
        <h2 class="h2" style="text-wrap:initial">Support for Every Part of Family Life <i class="las la-smile-wink" style="display:inline-block;color:#37B5FF;animation:wiggle 2.5s ease-in-out infinite"></i></h2>
      </div>
      <p class="body-16" style="max-width:380px">Mom Helpers list the services they offer along with their hourly rate. Need something a little different? Helpers can offer custom services too.</p>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px">
      ${services.map(([file, w, h, name, desc], i) => `<a href="/app/auth/sign-up" class="svc${(i + Math.floor(i / 4)) % 2 ? ' pink' : ''}">
        <span class="t">${name}</span>
        <span class="d">${desc}</span>
        <img class="art" src="/assets/services/${file}.webp" width="${w}" height="${h}" alt="" loading="lazy">
      </a>`).join('\n      ')}
    </div>
  </div>
</section>

<section data-section="Testimonials" class="wrap" style="padding:clamp(56px,8vw,96px) clamp(24px,5vw,96px) 48px">
  <div class="grid-cards">
    ${quotes.map(([initial, rot, text, who]) => `<figure class="quote" style="transform:rotate(${rot})">
      <blockquote>${text}</blockquote>
      <figcaption><span class="avatar">${initial}</span><span>${who}</span></figcaption>
    </figure>`).join('\n    ')}
  </div>
</section>

<section data-section="Neighbourhood" class="wrap" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)">
  <div class="card-shadow" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));border-radius:14px;overflow:hidden;background:#fff;border:1.5px solid #D6E2F2">
    <div style="min-height:320px">${photo({ src: 'https://images.unsplash.com/photo-1658314755707-1fbdf7c40145?auto=format&fit=crop&w=1200&q=80', alt: 'Front porch, residential Canadian street', credit: 'Photo by Centre for Ageing Better on Unsplash', href: 'https://unsplash.com/@ageing_better' })}</div>
    <div class="stack-24" style="padding:clamp(28px,4vw,56px)">
      <p class="eyebrow">Poppynz in Your Neighbourhood</p>
      <h2 class="h2-sm">Trusted Help, Right Around the Corner</h2>
      <p class="lead">We match you with Mom Helpers by distance, so the person watering your plants or walking your dog is usually just a few blocks away, a trusted neighbour, ready when you need them.</p>
      <div style="display:flex;flex-wrap:wrap;gap:10px">
        ${cities.map((c) => `<span class="city"><i class="las la-map-marker"></i>${c}</span>`).join('')}
        <span style="display:inline-flex;align-items:center;gap:6px;padding:8px 14px;border-radius:999px;border:1.5px dashed #C5C6D2;font:500 14px 'Inter';color:#444650;transform:rotate(-2deg)"><i class="las la-star" style="color:#EA42B9"></i>Your city next?</span>
      </div>
      <p class="muted-14">All prices in CAD. Data handled under PIPEDA.</p>
    </div>
  </div>
</section>

<section data-section="Become a helper" class="wrap" style="padding:0 clamp(24px,5vw,96px) clamp(56px,8vw,96px)">
  <div class="grid-2 navy shadow-deep" style="padding:clamp(32px,5vw,64px);border-radius:14px">
    <div class="stack-24">
      <p class="eyebrow-light"><span class="dash"></span>For helpers</p>
      <h2 class="h2-light">Earn Flexibly. <span class="accent">Support</span> Your Community.</h2>
      <p class="lead-light" style="max-width:560px">Become a Mom Helper and earn income on your own schedule. Set your services and hourly rate in CAD, work when and where you choose, and keep 85% of what you earn. Experienced helpers can grow into Major-domo status.</p>
      <div class="btn-row">
        <a href="/app/auth/sign-up" class="btn-primary-14">Become a helper</a>
        <a href="/for-helpers" class="btn-ghost-light-15">See what’s required</a>
      </div>
    </div>
    <div style="height:clamp(240px,30vw,340px);border-radius:14px;overflow:hidden">${photo({ src: 'https://images.unsplash.com/photo-1583468991267-3f068b607ae1?auto=format&fit=crop&w=1000&q=80', alt: 'Tutor and student at a kitchen table', credit: 'Photo by Adam Winger on Unsplash', href: 'https://unsplash.com/@awcreativeut' })}</div>
  </div>
</section>

<section data-section="Final CTA" class="cta band-top">
  <div class="cta-inner">
    <h2 class="h2-cta">Ready to Find Your Perfect Helper?</h2>
    <p>Join Poppynz today and connect with certified Mom Helpers in your area. Sign in with a magic link, no password needed.</p>
    <div class="btn-row-center">
      <a href="/app/auth/sign-up" class="btn-primary">Find a helper</a>
      <a href="/app/auth/sign-up" class="btn-outline">Become a helper</a>
    </div>
  </div>
</section>

` + footer() + TAIL;

export default { file: 'index.html', html };

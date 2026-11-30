// Blog posts: one entry per article page under /blog/<slug>, also used for the cards on /blog.
// Order: newest first. The first entry is the featured post on the listing page.

export const img = (id, w) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=80`;

const vg = ['Photo by Vitaly Gariev on Unsplash', 'https://unsplash.com/@silverkblack'];
const cab = ['Photo by Centre for Ageing Better on Unsplash', 'https://unsplash.com/@ageing_better'];
const aw = ['Photo by Adam Winger on Unsplash', 'https://unsplash.com/@awcreativeut'];
const pic = ['Photo by Picsea on Unsplash', 'https://unsplash.com/@picsea'];
const bm = ['Photo by Ben Mullins on Unsplash', 'https://unsplash.com/@benmullins'];
const jr = ['Photo by Jessica Rockowitz on Unsplash', 'https://unsplash.com/@jessicarockowitz'];

const team = ['P', 'Poppynz team'];

const check = (t) => `<li><i class="las la-check" style="color:#0B7A52"></i><span>${t}</span></li>`;
const minus = (t) => `<li><i class="las la-minus" style="color:#757681"></i><span>${t}</span></li>`;
const callout = (t) => `<div class="callout"><i class="las la-info-circle"></i><p>${t}</p></div>`;
const quote = (t, by = 'Poppynz team') => `<blockquote class="quote shadow-deep"><i class="las la-quote-right" aria-hidden="true"></i><p>${t}</p><footer>${by}</footer></blockquote>`;

export const posts = [
  {
    slug: 'vulnerable-sector-check', tag: 'Safety', read: '8 min read', date: '12 Sept 2026', updated: '18 Sept 2026',
    title: 'What a Vulnerable Sector Check actually checks, and what it doesn’t',
    excerpt: 'Every Poppynz helper has one. Here’s how it differs from a standard police check, why it takes longer, and how to read one if a helper shares it with you.',
    photo: ['photo-1714646793075-6dbfc604e664', 'Helper and child on the living-room floor', ...vg],
    caption: 'A Vulnerable Sector Check is required for anyone working with children or vulnerable adults in a position of trust.',
    author: team, moreTitle: 'More on Safety',
    intro: 'If you’ve ever hired anyone to look after your kids, you’ve probably been told they have a “police check”. That phrase covers three very different documents. The one that matters most for childcare, and the one every Poppynz helper must hold, is the <strong>Vulnerable Sector Check</strong>, or VSC.',
    sections: [
      ['what-is', 'What a VSC is', `<p>A VSC is the deepest of the three levels of record check issued by Canadian police services. It exists for one situation: a person taking a position of trust or authority over children or vulnerable adults. Helpers can’t simply request one for themselves; the organisation asking for it, in this case Poppynz through our partner Credibled, must confirm the role qualifies.</p>
<p>It’s built on top of the two lighter checks, so everything they cover, it covers too. The difference is what gets added on top.</p>`],
      ['three-levels', 'The three levels, side by side', `<div class="levels">
  <div class="level"><span class="n">LEVEL 1</span><h3>Criminal Record Check</h3><p>Convictions on the national repository. Same-day, name-based.</p><span class="tag" style="color:#B3261E"><i class="las la-times"></i>Not enough for childcare</span></div>
  <div class="level"><span class="n">LEVEL 2</span><h3>Criminal Record &amp; Judicial Matters</h3><p>Adds outstanding charges, warrants, peace bonds and probation.</p><span class="tag" style="color:#0B7A52"><i class="las la-check"></i>Required by Poppynz</span></div>
  <div class="level hi"><span class="n">LEVEL 3</span><h3>Vulnerable Sector Check</h3><p>Adds pardoned sexual offences and local non-conviction records.</p><span class="tag" style="color:#0B7A52"><i class="las la-check"></i>Required by Poppynz</span></div>
</div>
<p>The first two are what most people mean by “police check”. They confirm whether someone has criminal convictions on the national database. Only the VSC goes further and asks the local police to search for <em>pardoned</em> sexual offences and non-conviction information they consider relevant to the role.</p>`],
      ['what-it-checks', 'What it checks, and what it doesn’t', `<div class="cmp-grid">
  <div class="cmp card-shadow"><h3><i class="las la-check-circle" style="color:#0B7A52"></i>Included</h3><ul>
    ${['Criminal convictions on the national repository', 'Outstanding charges and warrants', 'Judicial orders such as peace bonds and probation', 'Pardoned sexual offences (record suspensions)', 'Local police non-conviction information relevant to the role'].map(check).join('\n    ')}
  </ul></div>
  <div class="cmp card-shadow"><h3><i class="las la-times-circle" style="color:#B3261E"></i>Not included</h3><ul>
    ${['Records from outside Canada', 'Driving history or provincial offences', 'Credit history or employment references', 'Youth records, in most circumstances', 'Anything that happens <em>after</em> the check is issued'].map(minus).join('\n    ')}
  </ul></div>
</div>
<p>That last point is the one families forget. A VSC is a snapshot. It says nothing about what a person did last week. This is why we ask helpers to renew theirs every two years, and why the Vetted badge on a profile shows the date it was last reviewed.</p>
${quote('A clear check is the start of trust, not the end of it. It tells you what the police know. It doesn’t tell you who someone is.')}`],
      ['why-longer', 'Why it takes longer', `<p>A basic check can come back in minutes. A VSC routinely takes one to four weeks, and here’s why: if the applicant’s name and date of birth match anyone with a pardoned sexual offence, the police must confirm identity with fingerprints before the result is released. Common names get caught in this net constantly. It isn’t a red flag, just a slow one.</p>
<p>Two practical consequences for you as a family. First, a helper who says “my VSC is still in progress” is telling the truth more often than not. Second, on Poppynz, helpers don’t appear in search until the result is in and a person on our team has read it, so what you see in the app is already past this step.</p>`],
      ['how-to-read', 'How to read one if a helper shares it', `<p>Helpers aren’t obliged to show you the document, but many do. A few things to look for:</p>
<ol>
  <li><strong>The issuing service.</strong> It should be a Canadian police service, and the address on it should be where the helper lives.</li>
  <li><strong>The level.</strong> The heading will say “Vulnerable Sector” explicitly. If it just says “Criminal Record Check”, it’s the lighter level.</li>
  <li><strong>The date.</strong> Anything older than two years is out of date for Poppynz purposes.</li>
  <li><strong>The result.</strong> It’s usually a single line: “No record”, or a list. If there is a list, that’s a conversation, not automatically a no.</li>
</ol>
${callout('A record check is personal information under PIPEDA. If a helper shares theirs, don’t photograph it, forward it, or store it. Look, and hand it back.')}`],
      ['poppynz', 'What Poppynz does with it', `<p>Every helper submits government photo ID, an enhanced criminal record check and a VSC before their profile goes live. The checks are fetched through Credibled and read by a member of our team, not an algorithm. If anything on the result needs a second look, we talk to the helper before deciding. Families never see the document itself, only the Vetted badge and its review date.</p>
<p>You can read the full process, including what we ask of families in return, on our <a href="/safety-and-trust" class="inline">Safety &amp; Trust</a> page.</p>`],
    ],
    tags: ['Safety', 'For families', 'Verification', 'PIPEDA'],
    related: ['why-families-get-verified', 'reading-a-helper-profile', 'put-it-in-writing'],
  },

  {
    slug: 'hourly-rate', tag: 'For helpers', read: '5 min read', date: '4 Sept 2026',
    title: 'How to set an hourly rate you can stand behind',
    excerpt: 'What helpers in Mississauga and Ottawa charge for childcare, tutoring and meal prep, and how the 15% service fee works.',
    photo: ['photo-1583468991267-3f068b607ae1', 'Helper at a kitchen table', ...aw],
    caption: 'Your rate is the first thing a family sees after your photo. It should say something true about you.',
    author: team, cta: 'helper', moreTitle: 'More from the blog',
    intro: 'New helpers ask us this more than anything else: “What should I charge?” There’s no single right number, but there is a wrong way to pick one, which is to guess low and hope. Here is how helpers who stay busy on Poppynz work it out.',
    sections: [
      ['start-with-the-market', 'Start with what families near you pay', `<p>Rates on Poppynz are set by helpers, in CAD, per service. Looking across active profiles in Mississauga and Ottawa this summer, the middle of the range looks like this:</p>
<div class="levels">
  <div class="level"><span class="n">CHILDCARE</span><h3>$28/hr</h3><p>In-home care for one or two children, evenings and weekends included.</p></div>
  <div class="level hi"><span class="n">TUTORING</span><h3>$32/hr</h3><p>Grades 1 to 6, homework help and reading. ECE or teaching background pushes this up.</p></div>
  <div class="level"><span class="n">MEAL PREPARATION</span><h3>$26/hr</h3><p>Cooking in the family’s kitchen, usually a two or three hour block.</p></div>
</div>
<p>Treat these as a reference, not a rule. Helpers with a first-aid certificate, an ECE diploma or a PSW certificate sit above the middle. Someone new to paid care work sits a little below it, for a while.</p>`],
      ['price-per-service', 'Set a rate per service, not one number', `<p>Your profile lists each service you offer with its own hourly rate. That’s deliberate. Meal prep and tutoring ask different things of you, and families understand that they cost different amounts. A single flat rate usually means you’re underpaid for the hard work and overpriced for the easy work.</p>
<p>If you offer something not on the standard list, such as piano practice supervision or help with a newborn overnight, add it as a custom service with its own rate. Families search by service, so a specific line brings you specific requests.</p>`],
      ['the-service-fee', 'How the 15% service fee works', `<p>Families see your rate. After each tracked session you receive that rate minus the 15% Poppynz service fee, in CAD, to your linked account. The fee covers payments, the written agreement, session tracking, messaging and support. There is no sign-up fee, no monthly fee, and no charge for requesting your background checks through Credibled.</p>
<div class="cmp-grid">
  <div class="cmp card-shadow"><h3><i class="las la-calculator" style="color:#005782"></i>A three-hour session at $28/hr</h3><ul>
    ${check('Your rate × 3 hours: $84.00')}
    ${minus('Poppynz service fee, 15%: − $12.60')}
    ${check('<strong>You receive: $71.40 CAD</strong>')}
  </ul></div>
</div>
${callout('Work backwards from what you need to take home. If $25 an hour is your floor, a listed rate of $29.50 gets you there after the fee. Families pay your rate plus a 5% service fee on their side, which you never see.')}`],
      ['when-to-raise-it', 'When to raise it', `<p>Raise your rate when your profile has earned it, not when a month feels thin. The signals families actually read are completed agreements, reviews, and the Major-domo title, which marks helpers with a sustained record on Poppynz. Once you have a few of those, a higher rate stops looking like a gamble to them.</p>
<ol>
  <li><strong>Change the rate on your profile first.</strong> It applies to new agreements only. Existing agreements keep the rate written in them until both of you update it.</li>
  <li><strong>Tell your regular families before they see it.</strong> A message a couple of weeks ahead, with the new rate and the date it starts, is enough. Most say yes.</li>
  <li><strong>Move in small steps.</strong> Two dollars an hour every six months lands better than eight dollars once.</li>
</ol>`],
      ['stand-behind-it', 'A rate you can stand behind', `<p>The test is simple. If a family asks why you charge what you charge, you should have a one-sentence answer that doesn’t start with “sorry”. Your training, your track record, what similar helpers nearby charge, and what you need to make the work sustainable are all good sentences. “I wasn’t sure” isn’t.</p>
${quote('Underpricing doesn’t make you kind. It makes you tired, and tired helpers leave. Charge what lets you keep showing up.')}`],
    ],
    tags: ['For helpers', 'Rates & fees', 'Getting started'],
    related: ['put-it-in-writing', 'reading-a-helper-profile', 'tuesday-check-in'],
  },

  {
    slug: 'tuesday-check-in', tag: 'Elder care', read: '6 min read', date: '28 Aug 2026',
    title: 'The Tuesday check-in: what a good elderly visit looks like',
    excerpt: 'Twenty minutes, a cup of tea and a short note home. A helper and a daughter describe the routine that works.',
    photo: ['photo-1702648156180-25d8be9c9527', 'Older man and helper on a sofa', ...cab],
    caption: 'Most check-ins are unremarkable. That is the point of them.',
    author: team, moreTitle: 'More from the blog',
    intro: 'Robert is 81 and lives alone in Calgary. His daughter Danielle lives forty minutes away and works full time. Twice a week, on Tuesday and Friday mornings, a Poppynz helper named Jean lets herself in with the paper. We asked both of them what a visit actually looks like.',
    sections: [
      ['what-a-check-in-is', 'What a check-in is, and isn’t', `<p>An elderly check-in is a short, scheduled visit whose whole purpose is to confirm someone is all right and to leave them a little better than you found them. It’s company, a look around, and a note to the family. It isn’t personal care. Helpers on Poppynz don’t bathe, dress or lift, and they don’t give medication. If a family needs that, they need a PSW, and some of our helpers hold that certificate and list it on their profile.</p>
<div class="cmp-grid">
  <div class="cmp card-shadow"><h3><i class="las la-check-circle" style="color:#0B7A52"></i>A check-in includes</h3><ul>
    ${['A hello at an agreed time, at the door or with a key', 'A look around: heating, food in the fridge, the phone working', 'Conversation, a hot drink, the paper, a short walk if wanted', 'A short written note to the family after each visit'].map(check).join('\n    ')}
  </ul></div>
  <div class="cmp card-shadow"><h3><i class="las la-times-circle" style="color:#B3261E"></i>A check-in doesn’t include</h3><ul>
    ${['Personal care such as bathing or dressing', 'Giving or managing medication', 'Lifting, transfers or mobility support', 'Anything medical, ever'].map(minus).join('\n    ')}
  </ul></div>
</div>`],
      ['the-routine', 'The routine that works', `<p>Jean’s visits run about twenty minutes, and they run the same way every time. “I put the kettle on before I say anything else,” she says. “While it boils I walk through the kitchen and the hall. Then we sit down and I lose the argument about the Flames.”</p>
<ol>
  <li><strong>Arrive at the same time.</strong> Robert knows it’s Jean at 9:30, not a stranger. Consistency is most of the comfort.</li>
  <li><strong>Look before you talk.</strong> Is the house warm? Is there food that isn’t past its date? Any mail piling up, any new bruise, any smell of gas? Two minutes, quietly.</li>
  <li><strong>Sit down.</strong> The visit is the conversation, not the checklist. Twenty minutes of real attention beats an hour of hovering.</li>
  <li><strong>Leave a note.</strong> Before she goes, Jean writes three or four lines in the app for Danielle.</li>
</ol>`],
      ['the-note-home', 'The note home', `<p>Danielle says the note is the whole reason she books the visits. “I don’t need a report. I need to know he ate, he was himself, and nothing looked off.” A good note is short, specific and boring: what he had for breakfast, what mood he was in, and anything that changed since last time. Jean’s note from a Tuesday in July read, in full: “Porridge, grumpy about the rain, new stack of unopened mail on the hall table, otherwise fine.”</p>
${quote('I don’t need a report. I need to know he ate, he was himself, and nothing looked off. That’s all I wanted.', 'Danielle, Calgary')}`],
      ['setting-it-up', 'Setting it up on Poppynz', `<p>Check-ins are booked like any other service on Poppynz: the family and helper agree the details and put them into a written agreement before the first visit. For elder care, the agreement should be specific about a few things families often leave out.</p>
<ul class="checks">
  ${check('The days and the time window, and who holds a key')}
  ${check('What “fine” means for this person, and what to do if there’s no answer at the door')}
  ${check('Who to call, in what order, if something is wrong')}
  ${check('The rate per visit and whether a longer stay is billed by the hour')}
</ul>
<p>Helpers are matched by distance from the older person’s home, not the family’s, so a daughter in Calgary can book a helper for her father in Mississauga. Every helper has a Vulnerable Sector Check, which covers vulnerable adults as well as children, and families complete a short safety check too.</p>`],
      ['when-to-escalate', 'When a visit turns into a phone call', `<p>Once, Jean arrived to find Robert in his chair, confused and cold, with the furnace off. She didn’t write a note. She called Danielle, then stayed until she arrived. The agreement had the order of calls written down, so there was no deciding to do.</p>
${callout('If a helper can’t get an answer at the door at the agreed time, the agreement should say what happens next: call the family first, then a neighbour, then emergency services. Write it down before it’s needed.')}`],
    ],
    tags: ['Elder care', 'For families', 'For helpers'],
    related: ['why-families-get-verified', 'put-it-in-writing', 'hourly-rate'],
  },

  {
    slug: 'put-it-in-writing', tag: 'Agreements', read: '4 min read', date: '21 Aug 2026',
    title: 'Why we ask you to put it in writing',
    excerpt: 'The written agreement isn’t legalese. It’s hours, rate, and what happens when a session runs long.',
    photo: ['photo-1583468982228-19f19164aee2', 'Parent and child at a library table', ...aw],
    caption: 'An agreement takes about five minutes to fill in. Most arguments it prevents take longer.',
    author: team, moreTitle: 'More from the blog',
    intro: 'Every booking on Poppynz starts with a written agreement between the family and the helper. People sometimes hear “agreement” and picture a contract with clauses. It’s closer to a shared note: what, when, how much, and what happens if things run over.',
    sections: [
      ['whats-in-it', 'What’s actually in the agreement', `<p>The form is short on purpose. It asks for the things that cause misunderstandings when they’re left to memory.</p>
<ul class="checks">
  ${check('<strong>The service.</strong> Childcare, tutoring, meal prep, a check-in, or a custom service you’ve both described.')}
  ${check('<strong>The schedule.</strong> One-off or regular, with days and a time window.')}
  ${check('<strong>The rate.</strong> The helper’s hourly rate in CAD, copied from their profile at the time of signing.')}
  ${check('<strong>Overruns.</strong> What happens when a session runs long, and by how much before it’s billed.')}
  ${check('<strong>Cancellations.</strong> How much notice either side gives, and whether a late cancellation is paid.')}
  ${check('<strong>House notes.</strong> Allergies, pets, the neighbour with the spare key. Anything a helper should know before the first session.')}
</ul>
<p>Both of you confirm it in the app. From then on it’s the reference for every session booked under it.</p>`],
      ['when-a-session-runs-long', 'What happens when a session runs long', `<p>This is the line that earns the agreement its keep. Sessions on Poppynz are tracked in the app, so the time is never in dispute. What the agreement settles is what that time costs. A typical arrangement is that the first fifteen minutes over are free, and anything beyond that is billed at the agreed rate in quarter-hour blocks. Some families prefer a flat “ask first” rule. Either is fine, as long as it’s written down before it happens.</p>
${callout('Payment is automatic after each tracked session, at the rate in the agreement plus the 5% family service fee. Because the overrun rule is already in writing, nobody has to negotiate at the front door at 9pm.')}`],
      ['changing-it', 'Changing it later', `<p>Rates go up, schools change timetables, a second child arrives. Either side can propose a change from inside the agreement, and the other confirms it. The old version stays on record, so if a question ever comes up about what applied in March, the answer is there. A helper’s new profile rate applies only to new agreements; existing ones keep the rate they were signed at until both of you update it.</p>`],
      ['both-sides', 'Why it protects both sides', `<p>Families sometimes assume the agreement is there to protect the helper, and helpers assume it’s there to protect the family. It’s there for whoever remembers the conversation differently, which at some point is everyone. Written expectations are also what our support team works from if something does go wrong, and a helper’s record of completed agreements is part of what earns the Major-domo title.</p>
${quote('Nobody has ever regretted writing down the rate. Plenty of people have regretted not writing it down.')}`],
    ],
    tags: ['Agreements', 'For families', 'For helpers'],
    related: ['hourly-rate', 'reading-a-helper-profile', 'vulnerable-sector-check'],
  },

  {
    slug: 'reading-a-helper-profile', tag: 'For families', read: '7 min read', date: '14 Aug 2026',
    title: 'Reading a helper profile: photo, bio, rates, distance, Vetted',
    excerpt: 'Every field on a profile is there for a reason. Here is what to look for and what to ask about in your first message.',
    photo: ['photo-1713942590283-59867d5e3f8d', 'Helper reading to a child', ...vg],
    caption: 'A profile tells you what a helper does and what we have checked. The first message tells you the rest.',
    author: team, moreTitle: 'More from the blog',
    intro: 'When you search on Poppynz you see a list of helpers near you, each with a photo, a short bio, their services with hourly rates, the distance from your home, and a Vetted badge. That’s a lot of information in a small card. Here’s how to read it.',
    sections: [
      ['photo-and-bio', 'The photo and the bio', `<p>The photo is a real photo of the helper, checked against their government ID by a member of our team. It should look like a person you’d open the door to, not a headshot from a studio. The bio is written by the helper. Read it for specifics: which ages they’ve looked after, whether they mention a certificate, how they describe what they enjoy. A bio that names things (“I’ve done after-school pick-ups for two families for three years”) tells you more than one that promises things (“reliable, caring, flexible”).</p>`],
      ['services-and-rates', 'Services and rates', `<p>Each service a helper offers has its own hourly rate in CAD, set by the helper. A profile might list childcare at $28, tutoring at $32 and meal prep at $26. If a helper offers something unusual, it appears as a custom service with its own line. What you pay is the rate plus a 5% Poppynz service fee, and you see the total before you agree to anything. There are no subscriptions or minimums.</p>
${callout('A rate well below everyone nearby isn’t a bargain, it’s a question. Ask it kindly. Often the answer is “I’m new and building reviews,” which is fine.')}`],
      ['distance', 'Distance', `<p>Helpers are matched by distance from your postal code, not by city name, so someone across a municipal boundary can be closer than someone in “your” city. Distance matters more than people expect. A helper twelve minutes away can do a last-minute evening. A helper forty minutes away, however lovely, mostly can’t.</p>`],
      ['the-vetted-badge', 'The Vetted badge and its date', `<p>The badge means three things have been submitted and read by a person on our team: government photo ID, an enhanced criminal record check, and a Vulnerable Sector Check, both fetched through our partner Credibled. Families never see the documents themselves. What you see is the badge and the date it was last reviewed.</p>
<ul class="checks">
  ${check('<strong>Vetted</strong> with a recent date: the checks are in and were read by an admin.')}
  ${check('<strong>Major-domo</strong>: a helper with a sustained record here, completed agreements and a clean review history.')}
  ${check('<strong>Optional credentials</strong> such as first aid, ECE or PSW, verified when the helper uploads them.')}
</ul>
<p>Checks are renewed every two years. If you want to understand what the VSC does and doesn’t cover, we wrote it up in <a href="/blog/vulnerable-sector-check" class="inline">this article</a>.</p>`],
      ['first-message', 'What to ask in your first message', `<p>Messaging on Poppynz is end-to-end encrypted, and a helper can only see your profile once you’ve completed the short family safety check. Keep the first message concrete. Five questions that get useful answers:</p>
<ol>
  <li><strong>Availability.</strong> “Are you free Tuesdays and Thursdays from 3:30 to 6?” beats “What’s your availability?”</li>
  <li><strong>Experience with your situation.</strong> Twins, a toddler with a peanut allergy, a grade 4 reader who hates reading. Say it and ask.</li>
  <li><strong>How they’d handle a specific moment.</strong> Bedtime refusal, a scraped knee, a homework meltdown. You’re listening for calm, not a script.</li>
  <li><strong>References.</strong> Helpers aren’t required to give them, but many will offer a family they’ve worked with here.</li>
  <li><strong>A short first booking.</strong> Two hours while you’re home. It answers more than any message can.</li>
</ol>
${quote('The profile tells you what we checked. The first booking tells you whether your kids run to the door.')}`],
    ],
    tags: ['For families', 'Verification', 'Getting started'],
    related: ['vulnerable-sector-check', 'why-families-get-verified', 'put-it-in-writing'],
  },

  {
    slug: 'why-families-get-verified', tag: 'Safety', read: '5 min read', date: '7 Aug 2026',
    title: 'Why families get verified too',
    excerpt: 'Helpers walk into strangers’ homes. The family safety check is how we make that a fair exchange.',
    photo: ['photo-1504151932400-72d4384f04b3', 'Parent holding a baby, reading', ...pic],
    caption: 'Trust runs both ways. A helper needs to know who is on the other side of the door as much as you do.',
    author: team, moreTitle: 'More on Safety',
    intro: 'Most of what we write about safety is about helpers: the ID, the record checks, the Vulnerable Sector Check read by a person on our team. Families sometimes ask why, when they sign up, we ask them to complete a short safety check as well. The honest answer is that a helper walking into your home is trusting you at least as much as you are trusting them.',
    sections: [
      ['the-other-side-of-the-door', 'The other side of the front door', `<p>Think about the first booking from the helper’s side. She’s arriving alone, often in the evening, at an address she’s never been to, to spend hours with people she’s met once in a message thread. On most platforms she has nothing to go on but a first name. Helpers told us, plainly, that this is why they turn down bookings. So we did something about it.</p>`],
      ['what-the-check-is', 'What the family safety check is', `<p>It’s short, and it happens once, when you create your family account. You sign in with a magic link by email, so there’s no password to reuse or leak. Then we ask you to confirm who you are and tell us about your household: who lives there, how many children and their ages, and the address where care will take place. A member of our team looks at it before your profile becomes visible to helpers.</p>
<div class="cmp-grid">
  <div class="cmp card-shadow"><h3><i class="las la-check-circle" style="color:#0B7A52"></i>What we ask for</h3><ul>
    ${['Confirmation of your identity', 'Your address and postal code, for distance matching', 'Who is in the household, including children’s ages', 'A contact phone number'].map(check).join('\n    ')}
  </ul></div>
  <div class="cmp card-shadow"><h3><i class="las la-times-circle" style="color:#B3261E"></i>What we don’t ask for</h3><ul>
    ${['A criminal record check on families', 'Income, employment or credit information', 'Access to your social media', 'Anything about your children beyond their ages'].map(minus).join('\n    ')}
  </ul></div>
</div>`],
      ['what-helpers-see', 'What helpers see, and what they don’t', `<p>Helpers never see what you submitted. They see that your family is verified, your first name, your neighbourhood and the distance to you, the ages of the children, and the services you’re looking for. Your full address is shared only once an agreement is in place. Everything you send us is handled under PIPEDA and our own <a href="/privacy-policy" class="inline">privacy policy</a>.</p>
${callout('Before a helper can see your profile at all, the safety check has to be complete. That’s why the search results you see are helpers who already know that every family who messages them has been through it.')}`],
      ['a-fair-exchange', 'A fair exchange', `<p>We ask a lot of helpers before their profile goes live, and we think that’s right. It would be strange to ask nothing of the people whose homes they walk into. The family safety check takes a few minutes, it happens once, and it means the helper who arrives on Tuesday at 3:30 already knows you’re who you say you are. That is what lets her say yes.</p>
${quote('Trust runs both ways. We built Poppynz so that it has to.')}`],
    ],
    tags: ['Safety', 'For families', 'For helpers', 'PIPEDA'],
    related: ['vulnerable-sector-check', 'reading-a-helper-profile', 'born-from-a-need'],
  },

  {
    slug: 'daycare-matching', tag: 'Daycare', read: '3 min read', date: '31 Jul 2026',
    title: 'Daycare matching, without the waitlist fee',
    excerpt: 'How registering interest works, what a daycare sees, and what we can and can’t promise.',
    photo: ['photo-1532789339108-2ebc484efbf1', 'Two children reading on a sofa', ...bm],
    caption: 'You tell us where and when. We tell daycares nearby. Nobody pays to be on a list.',
    author: team, moreTitle: 'More from the blog',
    intro: 'If you have looked for a daycare spot in a Canadian city recently you already know the routine: a form for every centre, a deposit to hold a place on a list that may never move, and no way to know whether anyone has read your name. Daycare matching on Poppynz is our attempt at something simpler.',
    sections: [
      ['how-registering-works', 'How registering interest works', `<p>You register interest once. We ask for four things and nothing else.</p>
<ol>
  <li><strong>Your postal code.</strong> So we know which area to watch. We match by distance, not by city name.</li>
  <li><strong>How many children, and their ages.</strong> Daycares accept specific age ranges, so this decides which openings apply to you.</li>
  <li><strong>When you need a spot.</strong> Your desired start date. Flexible is fine; say so.</li>
  <li><strong>How to reach you.</strong> Name, email and phone. We only pass these to a daycare with a matching opening.</li>
</ol>
<p>That’s it. No deposit, no per-centre form, no fee to be on the list.</p>`],
      ['what-a-daycare-sees', 'What a daycare sees', `<p>Daycares list themselves on Poppynz with their name and address, the number of spots and the ages they accept, a short description, and their contact details. When a daycare near you has an opening that fits your children’s ages and your start date, we send them your contact details and let you know we’ve done so. The daycare gets in touch with you directly; we don’t sit in the middle of that conversation.</p>
${callout('Your details go to a daycare only when there is a matching opening. Registering interest doesn’t put your name in front of every centre in the city.')}`],
      ['what-we-cant-promise', 'What we can and can’t promise', `<div class="cmp-grid">
  <div class="cmp card-shadow"><h3><i class="las la-check-circle" style="color:#0B7A52"></i>What we can promise</h3><ul>
    ${['No fee to register or to be matched', 'Your details shared only with a matching daycare', 'A notification whenever we pass your details on', 'You can withdraw at any time from your account'].map(check).join('\n    ')}
  </ul></div>
  <div class="cmp card-shadow"><h3><i class="las la-times-circle" style="color:#B3261E"></i>What we can’t promise</h3><ul>
    ${['A spot. Openings depend on daycares near you', 'A timeline. Some areas move in weeks, others in months', 'That a daycare is licensed or right for you: please check that yourself', 'To hold a place. The daycare decides who it enrols'].map(minus).join('\n    ')}
  </ul></div>
</div>`],
      ['getting-started', 'Getting started', `<p>Register interest from the <a href="/daycare-matching" class="inline">Daycare matching</a> page. If you run a daycare and have spots to fill, the same page has a short form to list them, and a real person on our team helps you get set up. While you wait for a spot, many families use a Poppynz helper for the hours a daycare would have covered; helpers are matched by distance from your home in the same way.</p>`],
    ],
    tags: ['Daycare', 'For families'],
    related: ['born-from-a-need', 'why-families-get-verified', 'reading-a-helper-profile'],
  },

  {
    slug: 'born-from-a-need', tag: 'Our story', read: '4 min read', date: '1 Jan 2025',
    title: 'Poppynz: Born From a Need, Fueled by Heart',
    excerpt: 'There was no one to call and no magic button to press. So we built one. The founder on why Poppynz exists.',
    photo: ['photo-1561525140-c2a4cc68e4bd', 'Family together outdoors at golden hour', ...jr],
    caption: 'The village we needed didn’t exist. Poppynz is our way of building it.',
    author: ['M', 'Mombie', 'Founder, Poppynz'], moreTitle: 'More from the blog',
    sections: [],
    body: `<p>For years, I’ve lived life at full speed, a constant hum of activity, a relentless pursuit of balance that often felt more like a tightrope walk. You know the feeling, that constant go, go, go where every task feels urgent, every responsibility weighs heavy? It’s the life of the sandwich generation, a place where the needs of aging parents and young children collide, amplified by the isolating reality of being an immigrant in a new city/ country, etc. My story isn’t unique. Like so many others, I found myself stretched thin, caught between the demands of caring for my parents and my partner’s parents, all while trying to raise my own family. The dream of a supportive village, the helping hands of grandparents nearby, remained just that – a dream. Distance, illness, and simple unavailability meant that the backup I so desperately craved just wasn’t there. There were days, and nights, that blurred together, a relentless cycle of tasks and to-dos. I longed for a moment of respite, a chance to simply breathe. A chance to shower without feeling like I was abandoning a child, a chance to focus on a work project without the constant worry of a parent’s well-being. I just wanted a sliver of time, a moment to recharge, so I could be the best version of myself – the perfect mom, daughter, sister, entrepreneur, colleague, and friend I so desperately wanted to be.</p>
<p>But the reality was, there was no one to call. No magic button to press for instant help. And in the quiet moments of exhaustion, a thought began to take root: What if there was? What if there was a service, a reliable, compassionate service, that could step in when you needed it most? A service that understood the unique pressures of navigating life without a built-in support system? A service that could provide that much-needed moment of alleviation, that precious window of time to simply be? That’s how Poppynz Inc. was born. It wasn’t a business plan hatched in a boardroom; it was a lifeline forged in the fires of personal experience. It was a response to the quiet desperation of feeling like you’re running on empty, with no refill in sight.</p>
<p>Poppynz is more than just a service; it’s a promise. A promise to provide that support, that helping hand, that moment of respite you deserve. We understand the weight of juggling multiple responsibilities, the ache of longing for family support that isn’t readily available. We know what it feels like to just want a chance to shower, to catch your breath, to feel human again. We’re here to offer that alleviation, that temporary reprieve, so you can step back into your life feeling recharged and ready to tackle whatever comes next. Because you deserve to be more than just a list of tasks and responsibilities. You deserve to be seen, supported, and given the chance to simply be. Poppynz is my way of building the village I so desperately needed, and my hope is that it can be your village too. We’re here to help you keep running on full cylinders, but with a support system that allows you to refuel along the way.</p>`,
    tags: ['Our story', 'For families'],
    related: ['why-families-get-verified', 'daycare-matching', 'vulnerable-sector-check'],
  },
];

export const bySlug = (slug) => {
  const p = posts.find((x) => x.slug === slug);
  if (!p) throw new Error('Unknown blog post: ' + slug);
  return p;
};

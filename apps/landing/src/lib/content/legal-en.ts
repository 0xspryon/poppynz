import type { LegalDoc } from "./legal";

/**
 * English text of the three legal documents. Full St3am Ahead Inc. operates the platform under
 * the name Poppynz. The Terms keep the numbering of the Terms of Service and Payment Policy
 * (effective 25 July 2026): the in-app Service Agreement points at "section 10" of it for
 * cancellations, so section 10 must stay the cancellations section.
 */

const UPDATED = "11 December 2026";

export const privacyEn: LegalDoc = {
  title: "Privacy Policy",
  intro:
    "How Full St3am Ahead Inc. dba Poppynz collects, uses, shares and protects your personal information when you use the Poppynz website and app.",
  note: `Last updated ${UPDATED}`,
  sections: [
    {
      n: "1",
      title: "Who we are and what this policy covers",
      items: [
        "Full St3am Ahead Inc. dba Poppynz (\"Poppynz,\" \"we,\" \"us\" or \"our\"), is a Canadian company located at 200 Bay Street, Suite 1200, Office 1338, Toronto, Ontario M5J 2J2.",
        "This Privacy Policy explains how we handle personal information through the Poppynz website, web and mobile applications, communications and related services (the \"Platform\"). It applies to families and clients, Mom Helpers, daycare providers, people who join our daycare interest list or newsletter, and visitors.",
        "We handle personal information in line with the Personal Information Protection and Electronic Documents Act (PIPEDA), applicable provincial privacy laws (including Quebec's Act respecting the protection of personal information in the private sector), and, where they apply, the privacy laws of other jurisdictions such as U.S. state laws.",
        "This policy does not cover the practices of daycare providers, other users or third-party services you deal with directly. Their own policies apply.",
      ],
    },
    {
      n: "2",
      title: "Our Privacy Officer",
      lead: "Our Privacy Officer is responsible for our compliance with this policy and with privacy law. You can reach them at support@poppynz.com (subject: \"Privacy Officer\") or by mail at Privacy Officer, Full St3am Ahead Inc., 200 Bay Street, Suite 1200, Office 1338, Toronto, Ontario M5J 2J2.",
    },
    {
      n: "3",
      title: "Information we collect",
      subs: [
        {
          title: "Information you give us",
          items: [
            "Account and contact information: name, email address, phone number, postal code, address, language and password.",
            "Profile information: photo, biography, experience, services offered or needed, rates, availability, languages, and reviews you write.",
            "Identity and screening information (Mom Helpers): government-issued identification, photos used to confirm identity, criminal record and vulnerable sector checks, first aid and other certifications, references and vouches, and notes from onboarding calls.",
            "Household and care information (families): information about the children, dependent adults and pets in your care, allergies, medical or behavioural considerations, routines, access instructions and emergency contacts. Share only what a Mom Helper needs to provide safe care.",
            "Contracts and bookings: services, schedules, rates, extra sessions, cancellations, reports, disputes and the electronic signatures recorded when you sign an agreement.",
            "Payment information: card details are collected and stored by our payment processor, Stripe, and are never stored on our servers. For Mom Helper payouts, Stripe collects banking and tax details it needs by law.",
            "Messages and support: messages sent through the Platform, emails, and the information you give us when you contact support.",
            "Daycare information: daycare name, address, licence details, available spaces and contact information, and, for the interest list, your postal code, number of children and desired start date.",
          ],
        },
        {
          title: "Information we collect automatically",
          items: [
            "Device and log information: IP address, browser and device type, operating system, pages viewed, dates and times, and error logs.",
            "Location: your approximate location from your postal code or address, used to show nearby Mom Helpers or families. We collect your device's precise location only if you allow it.",
            "Cookies: we use cookies that are needed to keep you signed in, keep the Platform secure and remember your language. See section 9.",
          ],
        },
        {
          title: "Information from others",
          items: [
            "Our background screening provider (Credibled) sends us the status and results of the checks a Mom Helper consents to.",
            "Stripe tells us whether payments, refunds and payouts succeeded.",
            "Other users may give us reviews, reports, vouches or references about you.",
          ],
        },
      ],
    },
    {
      n: "4",
      title: "Children and dependent adults",
      items: [
        "The Platform is for adults. You must be at least 18 to create an account. We do not knowingly collect personal information directly from children.",
        "Families provide information about children and dependent adults in their care. By doing so, you confirm you have the authority to share it, as a parent, guardian or authorized representative.",
        "We use this information only to arrange and provide care, keep it visible only to the Mom Helpers you work with and our authorized staff, and delete it as described in section 10.",
      ],
    },
    {
      n: "5",
      title: "How we use your information",
      items: [
        "To create and manage accounts and verify identity.",
        "To screen Mom Helpers, including identity verification, background checks and credential review, and to show verification badges.",
        "To match families with Mom Helpers and daycares, including search results by location.",
        "To form, sign and keep records of service agreements, bookings and extra sessions.",
        "To process payments, card authorizations, refunds and payouts, and to prevent fraud and chargebacks.",
        "To send transactional messages such as booking confirmations, receipts, reminders and safety notices.",
        "To provide support, investigate reports and disputes, and keep users safe.",
        "To maintain, secure, fix and improve the Platform.",
        "To send newsletters or marketing messages if you have agreed to receive them.",
        "To meet our legal, tax, accounting and regulatory obligations, and to establish or defend legal claims.",
      ],
    },
    {
      n: "6",
      title: "Consent",
      items: [
        "We collect, use and share personal information with your consent, except where the law allows or requires otherwise.",
        "We ask for your express consent before collecting sensitive information, such as background checks, identity documents and health information, and before sending marketing messages.",
        "You can withdraw your consent at any time, subject to legal or contractual limits, by contacting us. If you withdraw consent for information we need to provide a service, for example screening for a Mom Helper, we may not be able to provide that service.",
      ],
    },
    {
      n: "7",
      title: "How we share information",
      items: [
        "With other users: families can see a Mom Helper's profile, including name, photo, general area, services, rates, reviews and verification badges. Mom Helpers can see the profiles of families who contact them. Exact addresses and household details are shared only once a booking or contract is in place, and only with the people involved.",
        "With service providers who act on our behalf and only for that purpose, including payments (Stripe), background screening (Credibled), email delivery (Resend), maps and location (Google Maps), scheduling and video calls for onboarding (Calendly, Zoom), and secure hosting and file storage. They must protect the information and may not use it for their own purposes.",
        "For legal reasons: when required by law, a court order or a lawful request from authorities, or when needed to protect the safety of a child, a vulnerable person or anyone else.",
        "In a business transaction: if we are involved in a financing, merger, acquisition or sale of assets, information may be shared with the other party under confidentiality obligations and used only for that purpose.",
        "With your consent, in any other case.",
        "We do not sell your personal information, and we do not share it with third parties for their own advertising.",
      ],
    },
    {
      n: "8",
      title: "Storage outside your province or Canada",
      lead: "Some of our service providers store or process information outside your province or outside Canada, including in the United States. While there, it is protected by contract but may be accessible to courts, law enforcement and national security authorities under the laws of that country. Before transferring personal information outside Quebec, we assess whether it will receive adequate protection, as Quebec law requires.",
    },
    {
      n: "9",
      title: "Cookies and similar technologies",
      items: [
        "We use only cookies that are needed for the Platform to work: to keep you signed in, protect your account, prevent fraud and remember your language.",
        "We do not use advertising cookies or cross-site tracking.",
        "If we add analytics or other optional cookies in the future, we will update this policy and ask for your consent where the law requires it. We honour Global Privacy Control signals where required.",
        "You can block cookies in your browser settings, but parts of the Platform, such as signing in, may stop working.",
      ],
    },
    {
      n: "10",
      title: "How long we keep information",
      items: [
        "We keep personal information only as long as needed for the purposes in this policy, or longer where the law requires it.",
        "Account and profile information: while your account is open, and for a limited period after it is closed to handle outstanding bookings, payments, disputes and safety reports.",
        "Contracts, signatures, payments and tax records: at least six years after the end of the year they relate to, as Canadian tax law requires.",
        "Screening information: while the Mom Helper's account is active, and afterwards only as long as needed for legal, safety or dispute purposes.",
        "When information is no longer needed, we delete it or make it anonymous.",
      ],
    },
    {
      n: "11",
      title: "How we protect information",
      items: [
        "We use administrative, technical and physical safeguards suited to the sensitivity of the information, including encryption in transit, access controls limited to staff who need access, and secure storage for identity and screening documents.",
        "No system is completely secure. Please use a strong password and tell us right away at support@poppynz.com if you think your account has been compromised.",
        "If a privacy breach creates a real risk of significant harm, we will notify affected people and the privacy regulators as the law requires.",
      ],
    },
    {
      n: "12",
      title: "Your rights",
      items: [
        "You can ask to access the personal information we hold about you, to correct it, and to know how it has been used and shared.",
        "You can withdraw consent, close your account, and ask us to delete your information, subject to what we must keep by law.",
        "Where the law provides it, including in Quebec, you can also ask for a copy of your information in a commonly used technological format, and ask us to stop disseminating it or to de-index it.",
        "To make a request, email support@poppynz.com. We may need to confirm your identity. We will respond within 30 days, or tell you if we need more time as the law allows.",
        "If you are not satisfied with our response, you can complain to the Office of the Privacy Commissioner of Canada or, where applicable, your provincial regulator, such as the Commission d'accès à l'information du Québec.",
      ],
    },
    {
      n: "13",
      title: "Residents of the United States",
      items: [
        "The Platform is offered to people in Canada. If you live in the United States and use the Platform, you may have rights under your state's privacy law, such as the right to know, access, correct and delete your personal information, and to opt out of its sale, sharing for targeted advertising, or profiling.",
        "We do not sell personal information, share it for cross-context behavioural advertising, or use it for profiling that produces legal or similarly significant effects.",
        "To exercise a right, email support@poppynz.com. You may use an authorized agent. We will not discriminate against you for exercising your rights. If we decline your request, you may appeal by replying to our decision.",
      ],
    },
    {
      n: "14",
      title: "Automated processing",
      lead: "We use automated tools to sort search results, for example by distance and availability, and to flag possible fraud. We do not make decisions about you based solely on automated processing that have a legal or similarly significant effect without human review. You can ask us about the information and main factors used.",
    },
    {
      n: "15",
      title: "Marketing messages",
      lead: "We send newsletters and promotional messages only with your consent, in line with Canada's Anti-Spam Legislation. Every marketing message includes a way to unsubscribe. You will still receive transactional messages about your account, bookings and payments.",
    },
    {
      n: "16",
      title: "Changes to this policy",
      lead: "We may update this policy from time to time. We will post the new version on the Platform with a new \"last updated\" date and, for significant changes, notify you by email or in the app before they take effect.",
    },
    {
      n: "17",
      title: "Contact us",
      lead: "Questions, requests or complaints about privacy: Privacy Officer, Full St3am Ahead Inc. (Poppynz), support@poppynz.com, 200 Bay Street, Suite 1200, Office 1338, Toronto, Ontario M5J 2J2.",
    },
  ],
};

export const termsEn: LegalDoc = {
  title: "Terms of Service and Payment Policy",
  intro:
    "The binding agreement between you and Full St3am Ahead Inc. dba Poppynz for using the Poppynz website, app and payment features.",
  note: `Last updated ${UPDATED}`,
  sections: [
    {
      n: "1",
      title: "Definitions",
      lead: "These Terms of Service and Payment Policy (the \"Terms\") form a binding agreement between you and Full St3am Ahead Inc. dba Poppynz (\"Poppynz,\" \"we,\" \"us\" or \"our\"). They govern your use of the Poppynz website, applications, communications, payment features, daycare interest-list services and related offerings (the \"Platform\"). Poppynz is a marketplace. Except where Poppynz expressly enters into a separate written employment agreement, Poppynz does not itself provide the services listed on the Platform.",
      items: [
        "\"Booking\" means a request for Services accepted through the Platform, including a recurring service contract and each session under it.",
        "\"Caregiver Charges\" means the Caregiver Rate applied to the confirmed duration, scope or fixed price of a Booking.",
        "\"Caregiver Rate\" means the hourly, fixed or other rate set by a Mom Helper and shown before a Booking is confirmed.",
        "\"Client\" or \"Family\" means a person who requests, books, pays for or receives Services through the Platform.",
        "\"Eight Arms Club\" means the Poppynz rewards program described in section 28.",
        "\"Daycare Provider\" means a daycare, childcare centre, home childcare provider or other childcare business listed on or connected through the Platform.",
        "\"Hugs\" means the reward units of the Eight Arms Club. Hugs are a promotional incentive only. They are not money, a deposit, a gift card, a stored-value product or property of any User.",
        "\"Mom Helper\" or \"Caregiver\" means an individual who offers Services through the Platform. \"Mom Helper\" is a Poppynz brand term and does not require the person to be a mother or of any particular gender.",
        "\"Service Agreement\" means the written agreement a Client and a Mom Helper sign through the Platform for recurring Services.",
        "\"Services\" means the services arranged between a Client and a Mom Helper, such as childcare, meal preparation, light housekeeping, tutoring, elderly check-ins, pet minding and other agreed household support.",
        "\"User\" means any Client, Mom Helper, Daycare Provider or other person who uses the Platform.",
      ],
    },
    {
      n: "2",
      title: "Acceptance and eligibility",
      items: [
        "2.1 By creating an account, ticking an acceptance box, confirming a Booking, signing a Service Agreement, making a purchase or otherwise using the Platform, you confirm that you have read, understood and agree to these Terms and our Privacy Policy.",
        "2.2 You must be at least 18 and legally able to enter into a binding contract. A person acting for an organization confirms they have authority to bind it.",
        "2.3 If you do not agree to these Terms, do not use the Platform.",
        "2.4 Some features have additional terms shown when you use them. If they conflict with these Terms, the additional terms govern only that feature, to the extent of the conflict.",
      ],
    },
    {
      n: "3",
      title: "Platform role",
      items: [
        "3.1 Poppynz provides technology that lets Users find each other, communicate, agree terms and pay for Services. Poppynz is not a party to the performance of Services between a Client and a Mom Helper or Daycare Provider, except as expressly stated in these Terms.",
        "3.2 Poppynz does not control how a Mom Helper performs Services. Clients and Mom Helpers agree between themselves on scope, location, timing, instructions, supervision and conditions.",
        "3.3 Nothing in these Terms overrides the legal classification of a relationship. Employment, dependent-contractor, agency, tax, payroll and licensing status is decided by applicable law and the actual circumstances, not by labels used by the parties or on the Platform.",
        "3.4 The Platform is not an emergency, medical, home-health, nursing or security service, and is not a substitute for licensed professional advice or care. In an emergency, call 911.",
      ],
    },
    {
      n: "4",
      title: "Accounts and user information",
      items: [
        "4.1 You must provide accurate, current and complete information, including identity, payment, service, household and contact information, and keep it up to date.",
        "4.2 You are responsible for keeping your login details safe and for activity on your account. Tell us promptly at support@poppynz.com if you suspect unauthorized access.",
        "4.3 You may not impersonate anyone, create an account for someone without authority, keep fraudulent or duplicate accounts, or transfer your account without our written permission.",
        "4.4 We may ask for information reasonably needed to verify identity, eligibility, certifications, payment details or compliance, and may limit account features while verification is pending.",
      ],
    },
    {
      n: "5",
      title: "Mom Helper responsibilities",
      items: [
        "5.1 A Mom Helper must accurately describe their experience, skills, availability, rates, certifications, limits, and the Services they are willing and legally able to perform.",
        "5.2 A Mom Helper must perform accepted Services with reasonable care, skill, professionalism, punctuality and respect, and follow lawful and reasonable instructions.",
        "5.3 A Mom Helper is responsible for obtaining and keeping any licence, permit, registration, training, insurance, tax account or certification required for their Services or by law.",
        "5.4 A Mom Helper must not accept work beyond their competence or authorization, give medication without the Client's clear written instructions and any legally required qualification, provide regulated medical services without authorization, transport anyone without advance agreement and the required licence and insurance, or leave a child or dependent adult without agreed supervision.",
        "5.5 Unless the law or a separate written agreement provides otherwise, a Mom Helper is responsible for their own income reporting, tax filings, remittances, insurance, equipment and business expenses. Poppynz does not deduct or pay Canada Pension Plan contributions, Employment Insurance premiums or vacation pay for Mom Helpers using the marketplace. Poppynz may make deductions, reports or remittances when legally required.",
        "5.6 Applying for employment with Poppynz. A Mom Helper who has provided an average of at least 20 hours of Services per week through the Platform over 26 consecutive weeks may apply to Poppynz for an employee position. One week in that period may have no Services without breaking the period; that week counts toward the 26 weeks but is left out of the average. A week with no Services only because a Client cancelled does not count as that week off. Applications go through Poppynz's separate hiring process. Being eligible does not guarantee an interview, offer or employment, which Poppynz decides at its sole discretion. Any employment is governed only by a separate written employment agreement, which will provide the deductions, vacation pay and other entitlements the law requires.",
      ],
    },
    {
      n: "6",
      title: "Client and family responsibilities",
      items: [
        "6.1 Clients are responsible for deciding whether a Mom Helper is suitable for their needs, including reviewing their profile, communicating expectations, checking credentials and conducting any interview or verification they consider appropriate.",
        "6.2 Clients must give complete and accurate information about the Services, household, children, dependent adults, pets, allergies, medical or behavioural considerations, hazards, access instructions, emergency contacts and any equipment needed for safe care.",
        "6.3 Clients must provide a safe, lawful, respectful environment free of discrimination and harassment, and must not request illegal, dangerous, deceptive or undisclosed work.",
        "6.4 Clients remain responsible for parental, guardian, household-employer, payroll, tax, workplace-safety, insurance and other obligations that apply to them by law. Using the Platform does not transfer those obligations to Poppynz.",
        "6.5 Clients must make sure an authorized adult is available at the start and end of a Booking unless the parties expressly agree otherwise and the arrangement is lawful.",
      ],
    },
    {
      n: "7",
      title: "Daycare providers and daycare matching",
      items: [
        "7.1 Daycare Providers are solely responsible for the accuracy and legality of their listings and for all licences, approvals, staffing, insurance, policies and standards their operations require.",
        "7.2 Poppynz may offer an interest list, matching, notification, advertising or introduction service. Joining an interest list or receiving a match does not reserve or guarantee a daycare space, admission, price, start date, subsidy, licensing status or quality of care.",
        "7.3 Families must investigate a Daycare Provider themselves and contract directly with it. Poppynz is not responsible for a Daycare Provider's admission decisions, availability, acts, omissions or services.",
        "7.4 Any interest-list or advertising fee, billing frequency, taxes and total price are shown before purchase. These fees are non-refundable once the service begins, except where these Terms say otherwise or the law requires a refund.",
      ],
    },
    {
      n: "8",
      title: "Bookings and service agreements",
      items: [
        "8.1 A Booking is formed when the Users involved accept its details through the Platform and the Platform confirms it. The confirmation shows the details then available, such as Services, dates, times, location, Caregiver Rate, fees, taxes and the total amount authorized.",
        "8.2 Users must review Booking details and correct errors before confirming. Material changes to scope, duration, location or price must be documented through the Platform and may change the amount charged.",
        "8.3 Unless otherwise agreed, extensions are billed at the Caregiver Rate plus applicable fees. A Client authorizes additional charges for an extension they request, approve or knowingly receive, subject to applicable law.",
        "8.4 Users may not use the Platform to arrange prohibited Services or avoid legal requirements. Poppynz may decline or cancel a Booking that appears unsafe, unlawful, fraudulent, outside Platform scope or contrary to these Terms.",
        "8.5 Recurring Services are arranged under a Service Agreement that the Client and Mom Helper negotiate and sign through the Platform. The Service Agreement records the Services, rates, weekly schedule, fees and notice period, and forms part of the arrangement between them. Once signed, its terms cannot be changed: to change them, the parties end it and sign a new one.",
        "8.6 Extra sessions outside a recurring schedule take place only when both the Client and the Mom Helper confirm them through the Platform. Silence is never a confirmation. A Client who proposes or confirms an extra session authorizes Poppynz to charge the payment method on file for the amount shown at that time.",
      ],
    },
    {
      n: "9",
      title: "Payments, fees and payouts",
      items: [
        "9.1 All prices are in Canadian dollars unless the Platform clearly says otherwise.",
        "9.2 Caregiver Charges are calculated from the Caregiver Rate and the confirmed Booking details.",
        "9.3 Caregiver Service Fee. Poppynz deducts a service fee of 15% of the Caregiver Charges from the Mom Helper's payout. Subject to refunds, chargebacks, corrections, legal withholdings and other adjustments these Terms allow, the Mom Helper receives 85% of the Caregiver Charges.",
        "9.4 Family Service Fee. Poppynz charges the Client a service fee of 5% of the Caregiver Charges. This fee is added to, and does not reduce, the Caregiver Charges. Example: for $100.00 of Caregiver Charges, the Client pays $105.00 plus tax, Poppynz receives $20.00 ($15.00 from the Caregiver Charges and the $5.00 Family Service Fee), and the Mom Helper receives $85.00.",
        "9.5 Before a Client confirms a Booking or signs a Service Agreement, the Platform shows the Caregiver Charges, the Family Service Fee, applicable taxes, any other charges and the total to be authorized or charged.",
        "9.6 Applicable taxes are calculated and shown where required. The tax treatment of Caregiver Charges, fees and payouts may differ.",
        "9.7 Payments are processed by third-party payment providers. By adding a payment method or confirming a transaction, the Client authorizes Poppynz and its payment providers to verify the payment method and to authorize, collect, hold, settle, refund or otherwise process the amounts shown, as these Terms describe.",
        "9.8 A payment may be authorized or collected when a Booking is confirmed. For a Service Agreement, Poppynz places a hold on the Client's card before each billing cycle for that cycle's scheduled sessions and collects it on the cycle's first day, before care begins. If a hold is declined, Poppynz retries it; if payment has not succeeded when the cycle starts, that cycle's sessions are suspended until it does.",
        "9.9 Payouts are normally sent after the Services are completed, subject to confirmation steps, disputes, cancellations, refunds, chargebacks, fraud or compliance reviews, reserves and payment-provider processing times.",
        "9.10 Poppynz may correct payment errors and adjust amounts for agreed refunds, cancellations, chargebacks, duplicate transactions, extensions, suspected fraud, legal requirements or breaches of these Terms, and will explain material adjustments where reasonably practicable. Current fees are shown before each transaction; a fee change does not apply to a Booking or Service Agreement already confirmed.",
        "9.11 Users must not pay or accept payment for Services arranged through the Platform outside the Platform.",
      ],
    },
    {
      n: "10",
      title: "Cancellations, no-shows and refunds",
      items: [
        "10.1 Client cancellation at least 24 hours before the scheduled start: the Client receives a full refund of the Caregiver Charges and Family Service Fee for the cancelled session, with taxes adjusted.",
        "10.2 Client cancellation less than 24 hours before the scheduled start: the Client receives a refund of 75% of the Caregiver Charges and the full related Family Service Fee, with taxes adjusted. The remaining 25% of the Caregiver Charges is a late-cancellation charge paid to the Mom Helper as compensation.",
        "10.3 Mom Helper cancellation or no-show: the Client receives a full refund of the Caregiver Charges and Family Service Fee, with taxes adjusted. Poppynz may help the Client find another Mom Helper but does not guarantee a replacement.",
        "10.4 Client no-show or failure to provide access at the scheduled time: the session is generally non-refundable, but Poppynz may review exceptional circumstances.",
        "10.5 Incomplete, materially deficient or disputed Services are reviewed under section 11. A refund is not automatic just because a User is dissatisfied, but nothing in these Terms limits a refund or remedy the law requires.",
        "10.6 Refund timing depends on the payment provider and the User's financial institution, which Poppynz does not control.",
      ],
    },
    {
      n: "11",
      title: "Complaints and payment disputes",
      items: [
        "11.1 Report a service or payment concern through the Platform or to support@poppynz.com as soon as reasonably possible and, where practical, within 24 hours after the scheduled end of the session. Late notice may make investigation harder but does not remove rights that cannot lawfully be waived.",
        "11.2 Poppynz may request information, temporarily pause a payout, contact the Users involved and take reasonable interim or final action, including correcting a charge, releasing or reversing a payment, issuing a full or partial refund, restricting an account or declining further transactions.",
        "11.3 Users must take part honestly and provide relevant records reasonably available to them. Poppynz's internal decision does not limit any right or remedy that cannot be waived by law.",
        "11.4 Users must not knowingly submit a false dispute or improperly start a chargeback. Poppynz may recover chargeback costs caused by fraud or a material breach, to the extent the law allows.",
      ],
    },
    {
      n: "12",
      title: "Background checks, credentials and badges",
      items: [
        "12.1 A User authorizes Poppynz and its service providers to verify identity, credentials, references, criminal record or vulnerable sector screening and other eligibility information, where the User separately consents and the law permits.",
        "12.2 A badge or statement such as \"verified,\" \"background verified,\" \"vetted\" or \"certified\" means only that the stated Platform process was completed using the information available at the time. It is not a guarantee of identity, character, competence, future conduct, safety, suitability or the absence of a record.",
        "12.3 Checks may be incomplete, delayed, limited by jurisdiction or unable to reveal later events. Clients must make their own suitability decisions. Users must promptly tell us if a credential expires, is suspended or becomes inaccurate.",
        "12.4 Poppynz may remove a badge, request updated documents or restrict access when verification is incomplete, expired, disputed or no longer meets Platform requirements.",
        "12.5 Any fee for a screening check is shown before it is ordered. Once a check has been ordered from the screening provider, its fee is non-refundable except where the law requires otherwise.",
      ],
    },
    {
      n: "13",
      title: "Safety and prohibited conduct",
      lead: "Users must not:",
      items: [
        "engage in violence, abuse, neglect, exploitation, harassment, discrimination, retaliation, stalking, threats or sexual misconduct;",
        "request or perform unlawful, unsafe, deceptive, unlicensed or undisclosed work;",
        "possess or use illegal drugs while providing or receiving Services, or be impaired in a way that affects safety;",
        "bring an unauthorized person, child or animal to a Booking;",
        "photograph, record, post or disclose private household information without lawful authority and appropriate consent;",
        "avoid payment obligations, manipulate reviews, submit false credentials or misuse another User's personal information;",
        "use the Platform to recruit for unrelated schemes, sell prohibited goods, or facilitate trafficking or exploitation; or",
        "use automated means to scrape, copy, overload, probe or interfere with the Platform.",
      ],
      tail: "If anyone appears to be in immediate danger, call emergency services first. Safety concerns can also be reported to support@poppynz.com.",
    },
    {
      n: "14",
      title: "Privacy and confidentiality",
      items: [
        "14.1 Poppynz handles personal information as described in its Privacy Policy and in accordance with applicable privacy law.",
        "14.2 Users may receive sensitive information about children, dependent adults, homes, schedules, health, access codes and family circumstances. They must use it only as needed for the Booking, protect it from unauthorized access, and not keep or disclose it except with consent or as the law requires.",
        "14.3 Users must not post unnecessary medical, financial, identity or other highly sensitive information in open profile fields or messages.",
      ],
    },
    {
      n: "15",
      title: "Reviews and user content",
      items: [
        "15.1 Users keep ownership of the text, photos, reviews, profile information and other content they submit (\"User Content\").",
        "15.2 You grant Poppynz a worldwide, non-exclusive, royalty-free licence to host, store, reproduce, format, display and distribute your User Content as reasonably needed to operate, secure, improve and promote the Platform, subject to the Privacy Policy and applicable law.",
        "15.3 You confirm you have the rights and consents needed to submit your User Content and that it is accurate, lawful and does not infringe anyone's rights. Do not upload images or information about a child or another person without appropriate authority.",
        "15.4 Reviews must reflect genuine experiences and must not contain threats, discriminatory content, private information, false claims or unlawful material. Poppynz may moderate or remove content but does not pre-screen all of it.",
      ],
    },
    {
      n: "16",
      title: "Intellectual property",
      items: [
        "16.1 The Platform, including its software, design, branding, text, graphics, databases and the Poppynz trademarks, is owned by or licensed to Full St3am Ahead Inc. and protected by intellectual property laws.",
        "16.2 Subject to these Terms, Poppynz grants you a limited, revocable, non-exclusive, non-transferable licence to use the Platform for its intended personal or internal business purposes.",
        "16.3 You may not copy, sell, sublicense, reverse engineer, create derivative works from, remove ownership notices from or commercially exploit the Platform except as the law allows or with our written permission.",
      ],
    },
    {
      n: "17",
      title: "Third-party services and links",
      items: [
        "17.1 The Platform relies on or links to payment processors, identity-verification and screening providers, mapping services, communication tools and third-party websites. Their own terms and privacy practices may apply.",
        "17.2 Poppynz does not control and is not responsible for third-party content, availability, security or acts, except to the extent that responsibility cannot lawfully be excluded.",
      ],
    },
    {
      n: "18",
      title: "Insurance and risk",
      items: [
        "18.1 Mom Helpers, Clients and Daycare Providers are responsible for deciding on and obtaining insurance suited to their activities, such as liability, automobile, homeowner, tenant, business, professional, workplace-safety or employment-related coverage.",
        "18.2 Unless the Platform expressly says otherwise in writing, Poppynz does not provide insurance for any User, Booking, vehicle, home, injury, property loss or third-party claim.",
        "18.3 Users should check that their planned activities are covered by their insurance. The availability of the Platform or a Booking does not confirm coverage.",
      ],
    },
    {
      n: "19",
      title: "Suspension and termination",
      items: [
        "19.1 You may stop using the Platform and ask to close your account at any time, subject to outstanding Bookings, Service Agreements, payments, disputes, legal record-keeping and the Privacy Policy.",
        "19.2 Poppynz may investigate, restrict, suspend or terminate access, remove content, cancel a Booking, withhold or delay a payout as the law allows, or take other reasonable protective action if it believes there is fraud, a safety risk, unlawful conduct, non-payment, a material breach, failed verification, or risk to the Platform or another person.",
        "19.3 Where appropriate and lawful, Poppynz will give notice of a material restriction and a chance to contact support. Immediate action may be taken where reasonably necessary for safety, security, fraud prevention, legal compliance or the protection of others.",
        "19.4 Terms that by their nature should survive termination, including payment obligations, intellectual property, confidentiality, disclaimers, liability limits, indemnities, dispute terms and records, survive.",
      ],
    },
    {
      n: "20",
      title: "Platform availability and changes",
      items: [
        "20.1 Poppynz may add, change, suspend or discontinue features. We do not guarantee uninterrupted, error-free or universally available access.",
        "20.2 Poppynz may correct errors, perform maintenance, set reasonable usage limits or block access where needed for security or legal compliance.",
      ],
    },
    {
      n: "21",
      title: "Disclaimers",
      items: [
        "21.1 To the maximum extent permitted by law, the Platform is provided \"as is\" and \"as available,\" without representations, warranties or conditions of any kind, whether express, implied, statutory or collateral, including merchantability, fitness for a particular purpose, title, non-infringement, availability or accuracy.",
        "21.2 Poppynz does not guarantee that a User is suitable, that Services will be available or satisfactory, that a Booking will be completed, that a daycare space will become available, or that information from a User or third party is complete or current.",
        "21.3 Nothing in these Terms excludes a representation, warranty, condition, right or remedy that cannot lawfully be excluded or waived.",
      ],
    },
    {
      n: "22",
      title: "Limitation of liability",
      items: [
        "22.1 Nothing in these Terms limits liability that cannot lawfully be limited, including liability for Poppynz's own fraud, gross negligence or wilful misconduct, or for death or personal injury caused by Poppynz's negligence, where the law prohibits limiting it.",
        "22.2 To the maximum extent permitted by law, Poppynz and its directors, officers, employees, contractors, affiliates and agents are not liable for indirect, incidental, special, exemplary, punitive or consequential damages, or for loss of profits, revenue, data, opportunity, goodwill or anticipated savings, arising from the Platform, a Booking, Services, another User or third-party services.",
        "22.3 To the maximum extent permitted by law, Poppynz's total liability arising from these Terms, the Platform or a transaction will not exceed the greater of (a) the Poppynz service fees paid by or deducted from you in the six months before the event giving rise to the claim, and (b) CAD $100.",
        "22.4 These limits apply whatever the legal theory and even if a remedy fails of its essential purpose, but only to the extent enforceable under applicable law.",
      ],
    },
    {
      n: "23",
      title: "Indemnity",
      items: [
        "23.1 To the extent permitted by law, you will defend, indemnify and hold harmless Poppynz and its directors, officers, employees, contractors, affiliates and agents from third-party claims, losses, liabilities, damages, judgments, penalties and reasonable legal costs arising from your Services or receipt of Services, your breach of these Terms, your negligence, misconduct or violation of law, your User Content, or your infringement of another person's rights.",
        "23.2 This indemnity does not apply to the extent a claim was caused by the negligence, fraud, wilful misconduct or legal breach of the person seeking indemnification, and it does not restrict rights that cannot lawfully be waived.",
        "23.3 Poppynz may control the defence and settlement of an indemnified claim, acting reasonably. You must cooperate. Poppynz will not agree to a settlement that admits your personal wrongdoing or imposes a non-monetary obligation on you without your consent, which you will not unreasonably withhold.",
      ],
    },
    {
      n: "24",
      title: "Governing law and disputes",
      items: [
        "24.1 These Terms are governed by the laws of the Province of Ontario and the federal laws of Canada that apply in Ontario, without regard to conflict-of-law rules.",
        "24.2 Before starting a court proceeding, send a written description of the dispute and the resolution you want to support@poppynz.com and give Poppynz 30 days to respond. This does not suspend a limitation period or prevent urgent relief.",
        "24.3 Subject to consumer protection law and rights that cannot be waived, the courts of Ontario have jurisdiction over disputes about these Terms or the Platform, including the Small Claims Court where it has jurisdiction.",
        "24.4 Nothing in these Terms prevents a User from complaining to a regulator, law enforcement, a privacy authority, an employment standards authority, a consumer protection authority or any other body with jurisdiction.",
        "24.5 The Platform is offered to people in Canada. If you use it from outside Canada, including from the United States, you do so on your own initiative and are responsible for complying with local law, and these Terms remain governed by Ontario law. To the extent permitted by applicable law, disputes must be brought individually and not as a plaintiff or class member in a class or representative proceeding.",
        "24.6 If you are a consumer in Quebec or another province whose consumer protection law gives you rights that cannot be waived, including the right to sue in your home province, nothing in these Terms limits those rights.",
      ],
    },
    {
      n: "25",
      title: "Changes to these Terms",
      items: [
        "25.1 Poppynz may update these Terms. We will post the revised Terms and update the date at the top.",
        "25.2 For a material change, Poppynz will give reasonable notice through the Platform, by email or another appropriate method before it takes effect, unless an earlier change is reasonably required by law, security, fraud prevention or an urgent operational need.",
        "25.3 Where the law requires it, Poppynz will ask you to accept the change. Continued use after the effective date means acceptance only to the extent the law allows. Changes do not alter a confirmed Booking or signed Service Agreement unless the law requires it or the Users involved agree.",
      ],
    },
    {
      n: "26",
      title: "Electronic communications and signatures",
      items: [
        "26.1 You agree to receive transactional communications electronically, such as account notices, Booking confirmations, receipts, policy notices and safety or security messages. These are not marketing messages.",
        "26.2 Marketing messages are sent only with consent, in line with Canada's Anti-Spam Legislation. You can unsubscribe at any time without affecting transactional messages.",
        "26.3 Electronic acceptance, records, notices and signatures, including ticking a box and confirming on the Platform, are binding to the extent permitted by law. Keep your email address and contact information current.",
      ],
    },
    {
      n: "27",
      title: "General",
      items: [
        "27.1 These Terms, the Privacy Policy, Booking confirmations, any Service Agreement and any additional terms expressly incorporated at the point of transaction form the entire agreement between you and Poppynz about the Platform, subject to rights that cannot be waived.",
        "27.2 If a provision is held invalid or unenforceable, it will be limited to the minimum extent necessary and the rest of these Terms remains in effect.",
        "27.3 Poppynz's failure to enforce a provision is not a waiver. A waiver must be in writing and applies only to the specific case stated.",
        "27.4 You may not assign these Terms without Poppynz's written consent. Poppynz may assign them as part of a financing, reorganization, sale, merger or transfer of the Platform or business, subject to applicable law.",
        "27.5 Headings are for convenience only. \"Including\" means \"including without limitation.\" The singular includes the plural where appropriate.",
        "27.6 These Terms are available in English and French. Both versions are equally authoritative.",
        "27.7 Poppynz's protections, including identity and background vetting, payment protection and dispute support, apply only to communications, contracts and payments made through the Platform. If you choose to communicate, make arrangements or pay outside the Platform, you do so at your own risk, and Poppynz is not responsible for any loss, dispute or harm arising from those dealings.",
      ],
    },
    {
      n: "28",
      title: "Eight Arms Club (rewards program)",
      items: [
        "28.1 Participation. Every Client and Mom Helper with an account in good standing is a member of the Eight Arms Club at no cost. No purchase or payment is needed to join. You may stop taking part at any time by contacting support.",
        "28.2 Earning Hugs. You earn Hugs for the activities, in the amounts, and at the times shown on the Eight Arms Club page of the Platform when the activity takes place. Those rules form part of these Terms. Hugs are credited only after the qualifying activity is complete and any waiting period shown has passed. For example, Hugs for paid care are credited after the stated settlement period, so that a cancellation, refund or dispute can be taken into account first.",
        "28.3 Referrals and invitations. When you invite someone to Poppynz, you confirm that you know them and that they would reasonably expect to hear from you, and you consent to Poppynz sending the invitation on your behalf, naming you as the sender. Hugs for an invitation are earned only when the invited person is a real individual, opens their own account, verifies it, and meets any other condition shown. Each person counts once and only for the first User who invited them, and there is a limit on how many invitations can earn Hugs. Inviting yourself, creating or arranging accounts for people who do not intend to use the Platform, or any similar arrangement does not earn Hugs.",
        "28.4 Using Hugs. You may exchange Hugs for the rewards listed on the Eight Arms Club page for your type of account, while they are offered. Poppynz applies each reward after you request it, for example as a discount on a future Booking or a credit toward a background check. A reward does not reduce the amount paid to a Mom Helper for a Booking: Poppynz bears its cost. Rewards cannot be exchanged for cash or credit unless the law requires it, and cannot be combined, transferred or resold except as stated on the Eight Arms Club page. If Poppynz cannot apply a reward you requested, it returns the Hugs to your balance.",
        "28.5 No cash value; not transferable. Hugs have no cash value. They cannot be bought, sold, transferred, pooled, inherited or assigned, and they do not earn interest. Poppynz will not pay out Hugs in money, including when an account closes, except where the law requires it.",
        "28.6 Expiry. Hugs do not expire because time passes. Hugs end only as set out in sections 28.7, 28.8 and 28.9.",
        "28.7 Corrections and misuse. Poppynz may remove Hugs, or refuse or reverse a reward, where Hugs were credited in error or for activity that was later cancelled, refunded, charged back or found to be in breach of these Terms; and where Poppynz reasonably believes they were earned through fraud, false or duplicate accounts, self-referral or other misuse. Poppynz may suspend participation in the Eight Arms Club while it investigates, under section 19. Where appropriate and lawful, Poppynz will tell you about a correction and you may contact support about it.",
        "28.8 Account closure. If you close your account, or Poppynz terminates it under section 19.2, any Hugs and pending reward requests end at closure. Before closing your account you may use any Hugs you hold, subject to section 28.7.",
        "28.9 Changes to the program. Poppynz may change how Hugs are earned, the rewards offered and the number of Hugs a reward needs, or end the Eight Arms Club. Poppynz will give at least 30 days' notice through the Platform or by email before a change that reduces the value of Hugs you already hold takes effect, or before ending the program. During that notice period you may use the Hugs you hold under the existing rules. Changes that only add new ways to earn Hugs or new rewards may take effect immediately.",
        "28.10 Taxes. You are responsible for any tax that may apply to rewards you receive. Mom Helpers act as independent contractors (section 3), and a reward linked to their work on the Platform may be taxable income.",
        "28.11 Order of precedence. If the Eight Arms Club page and this section conflict, this section governs, except that the amounts and conditions for earning and using Hugs are those shown on the Eight Arms Club page.",
      ],
    },
    {
      n: "29",
      title: "Contact",
      lead: "Full St3am Ahead Inc. dba Poppynz, 200 Bay Street, Suite 1200, Office 1338, Toronto, Ontario M5J 2J2. Email: support@poppynz.com. You can ask us for a downloadable copy of these Terms at any time.",
    },
  ],
};

export const agreementEn: LegalDoc = {
  title: "Service Agreement",
  intro:
    "The standard agreement a family and a Mom Helper sign in the Poppynz app before recurring care begins. The services, rates, schedule, fees and dates are filled in from what they agree in the app.",
  note: `Last updated ${UPDATED}`,
  sections: [
    {
      n: "1",
      title: "Parties",
      items: [
        "1.1 The agreement is made through the Poppynz platform (the \"Platform\") between the Family and the Helper named in it, each a \"Party\" and together the \"Parties\".",
        "1.2 Full St3am Ahead Inc. dba Poppynz (\"Poppynz\"), operates the Platform and is not a Party to the agreement.",
      ],
    },
    {
      n: "2",
      title: "Services",
      items: [
        "2.1 The Helper agrees to provide the services listed in the agreement (the \"Services\"), at the hourly rates and weekly hours stated, with any agreed expectations.",
        "2.2 The Helper will perform the Services with reasonable care and skill, in a safe and professional manner, and in line with the agreed expectations and the Poppynz Community Guidelines.",
        "2.3 The Helper will perform the Services personally and may not send a substitute or subcontract any part of them without the Family's prior agreement through the Platform.",
        "2.4 Services not listed in the agreement are not covered by it.",
      ],
    },
    {
      n: "3",
      title: "Schedule and term",
      items: [
        "3.1 Sessions recur weekly, on the days and times listed in the agreement, in the time zone stated.",
        "3.2 The agreement starts on the start date stated. It ends on its end date, if it has one, or otherwise continues until ended under section 8.",
      ],
    },
    {
      n: "4",
      title: "Fees and payment",
      items: [
        "4.1 The agreement shows, for each week of the schedule, the care services amount, the Poppynz Family Service Fee, the total the Family pays, the Poppynz commission deducted from the Helper's earnings, the Helper's net amount, and any applicable taxes.",
        "4.2 Billing cycles. Poppynz places a pre-authorization hold on the Family's payment method before each billing cycle for that cycle's scheduled sessions, and captures the payment on the first day of the cycle, before any session in it takes place.",
        "4.3 Failed payment. If a pre-authorization is declined, Poppynz retries it. If payment has not succeeded by the start of the cycle, that cycle's sessions are suspended until it does, and the Helper is not required to provide suspended sessions.",
        "4.4 Payment to the Helper. Poppynz pays the Helper's net earnings through the Platform after the end of each cycle.",
        "4.5 Payments only through the Platform. The Parties agree not to offer, make or accept any payment for the Services, or for other care services arranged between them, outside the Platform while the agreement is in force.",
        "4.6 Taxes and statutory contributions. The Helper is responsible for reporting their own income and paying their own income tax, and any Canada Pension Plan contributions that apply to self-employment. No amount paid under the agreement includes, and neither the Family nor Poppynz will deduct or pay, Canada Pension Plan contributions, Employment Insurance premiums or vacation pay.",
      ],
    },
    {
      n: "5",
      title: "Extra sessions",
      items: [
        "5.1 Either Party may propose, through the Platform, an extra session outside the weekly schedule: a date, a start and end time, and one of the agreed Services at its agreed rate. An extra session may be dated a limited number of days in the past, to record a session that has already taken place.",
        "5.2 An extra session is agreed only when both Parties confirm it through the Platform. Silence is never a confirmation. A proposal not confirmed within the time shown lapses, and nothing is charged for it.",
        "5.3 The Family authorizes Poppynz to charge the Family's payment method on file for each extra session the Family proposes or confirms, at the agreed hourly rates plus the Poppynz Family Service Fee and applicable taxes, for the amount shown to the Family when it gives that authorization.",
        "5.4 The charge is made shortly after both Parties confirm, and until then either Party may cancel at no cost. It is added to the current cycle's payment if that payment has not yet been taken, or charged separately otherwise.",
        "5.5 If the charge is declined, Poppynz retries it. A declined extra-session charge does not affect the regular weekly schedule.",
        "5.6 The Helper is paid for an extra session once its charge succeeds. Once charged, an extra session is treated like any other session, including under section 6.",
      ],
    },
    {
      n: "6",
      title: "Cancellations and refunds",
      lead: "Cancelled sessions, no-shows and refunds are governed by section 10 of the Poppynz Terms of Service and Payment Policy, in the version both Parties accepted, which forms part of the agreement.",
    },
    {
      n: "7",
      title: "Conduct, safety and privacy",
      items: [
        "7.1 Each Party confirms that the information they gave on the Platform, including identity documents and any background checks, is true, current and complete, and will promptly update it if it changes.",
        "7.2 The Family will tell the Helper about anything relevant to providing the Services safely, including allergies, medical conditions, medications, emergency contacts and hazards in the home. In an emergency, the Helper will contact emergency services first and then the Family.",
        "7.3 Nothing in the agreement limits any duty either Party has by law, including any duty to report a child or vulnerable person in need of protection.",
        "7.4 Each Party will keep confidential the personal information they learn about the other Party and their household and use it only to perform the agreement, except where disclosure is required by law. The Helper will not photograph or record anyone in the Family's household, or post about them, without the Family's written consent.",
      ],
    },
    {
      n: "8",
      title: "Ending the agreement",
      items: [
        "8.1 Either Party may end the agreement at any time through the Platform by giving the notice period stated in it. Scheduled sessions continue, and are payable, until the notice period ends.",
        "8.2 Either Party may end the agreement immediately, without notice, if the other Party seriously or repeatedly breaches it, if the other Party's conduct puts anyone's health or safety at risk, or if Poppynz suspends or closes the other Party's account.",
        "8.3 Once signed, the agreement cannot be amended. To change its terms, the Parties end it and sign a new one through the Platform. Agreeing an extra session does not amend the agreement.",
        "8.4 Payment obligations already owed, and sections 6, 7.4, 9, 10 and 11, continue to apply after the agreement ends.",
      ],
    },
    {
      n: "9",
      title: "Relationship and responsibility",
      items: [
        "9.1 The Helper provides the Services as an independent contractor, not as an employee of the Family or of Poppynz, and is free to accept or decline work, set their availability and provide services to others. The agreement does not create an employment relationship, partnership, joint venture or agency between any of the Family, the Helper and Poppynz.",
        "9.2 Each Party is responsible for their own acts and omissions and, to the extent permitted by law, will indemnify the other against losses caused by their own negligence, wilful misconduct or breach of the agreement.",
        "9.3 Each Party is responsible for deciding whether to hold insurance suited to their circumstances.",
        "9.4 A Helper may apply to Poppynz for an employee position under section 5.6 of the Poppynz Terms of Service and Payment Policy. Applying does not change the agreement, which continues to apply as written unless ended under section 8.",
      ],
    },
    {
      n: "10",
      title: "Role of Poppynz",
      items: [
        "10.1 Poppynz provides the Platform the Parties used to find each other, agree terms and process payments. It is not a party to the agreement, does not employ, direct or supervise the Helper, and does not provide the Services.",
        "10.2 Poppynz's identity and background checks are limited in scope and are not a guarantee of anyone's conduct. Each Party remains responsible for their own decision to enter into the agreement.",
        "10.3 The Poppynz Terms of Service and Payment Policy and Privacy Policy apply to both Parties' use of the Platform. If they conflict with the agreement on a matter between the Family and the Helper, the agreement prevails.",
      ],
    },
    {
      n: "11",
      title: "General",
      items: [
        "11.1 The agreement, with the policies it refers to, is the entire agreement between the Parties about the Services and replaces any earlier discussions or arrangements.",
        "11.2 If any part is found invalid or unenforceable, the rest stays in effect.",
        "11.3 Neither Party may transfer the agreement to anyone else.",
        "11.4 Notices under the agreement must be given through the Platform.",
        "11.5 The Parties will first try to resolve any dispute in good faith, including through Poppynz's dispute process.",
        "11.6 The agreement is governed by the laws of the province or territory where the Services are performed and the federal laws of Canada that apply there.",
      ],
    },
    {
      n: "12",
      title: "Electronic signature",
      lead: "Each Party signs electronically on the Platform by ticking \"I have read and agree\" and confirming: the Family with \"Sign & send\", the Helper with \"Accept & sign\". The Parties agree this electronic signature is legally binding and has the same effect as a handwritten signature. Poppynz records who signed, when, and the exact text signed, and each Party can download a copy from the Platform.",
    },
  ],
};

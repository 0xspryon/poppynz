import type { OnboardingCopy } from './onboarding-copy';

/**
 * English copy for the onboarding reminders and document-status mails, from
 * "Poppynz onboarding nudge emails — spec" (Kay, Dec 8, 2026). Preliminary
 * until the approved copy arrives.
 *
 * Edit the words freely. Keep the {variables} (each text's allowed ones are
 * in onboarding-copy.ts) and put the button on its own line in square
 * brackets: "[{button}]". `bun test packages/mail` checks both, and
 * `bun packages/mail/scripts/onboarding-emails.ts` regenerates
 * docs/onboarding-emails-copy.md so the result can be read as sent.
 */
export const onboardingCopyEn: OnboardingCopy = {
  signature: {
    signOff: 'Powered by coffee & love,',
    name: 'Kay Ginsburg',
    title: 'Founder, CEO'
  },

  reminderFooter: {
    why: "You're getting this reminder because you started a profile on Poppynz.",
    unsubscribe: 'Unsubscribe from reminders',
    sender:
      'Full St3am Ahead Inc. (Poppynz), 200 Bay Street, Suite 1200, Office 1338, Toronto, ON M5J 2J2 · support@poppynz.com'
  },

  profileFields: {
    photo: 'your photo',
    firstName: 'your first name',
    lastName: 'your last name',
    phoneNumber: 'your phone number',
    location: 'your location',
    shortBio: 'a short introduction'
  },

  steps: {
    family: {
      location: {
        line: 'Add your home area so we can show you vetted helpers nearby. Helpers searching on Poppynz see your city, never your address.',
        button: 'Add my location',
        minutes: 2
      },
      needs: {
        line: "Tell us what help you're looking for, like after-school pickup or meal prep.",
        button: 'Choose services',
        minutes: 5
      },
      safety_check: {
        line: 'Upload your vulnerable sector check from your local police service.',
        button: 'Upload my safety check',
        minutes: 10
      },
      // When a family owes more than the safety check.
      documents: {
        line: 'Upload what we still need: {missing_documents} ({docs_done} of {docs_total} submitted).',
        button: 'Upload documents',
        minutes: 15
      },
      submit: {
        line: "Everything's in. Submit your profile and our team will review it.",
        button: 'Submit for review',
        minutes: 2
      }
    },
    'service-provider': {
      profile: {
        line: 'Add {missing_fields} so families get a feel for you.',
        button: 'Finish my profile',
        minutes: 10
      },
      services: {
        line: 'Choose the help you offer and what you charge.',
        button: 'Set services & rates',
        minutes: 10
      },
      documents: {
        line: 'Upload your {missing_documents} ({docs_done} of {docs_total} submitted). These are never shown to families.',
        button: 'Upload documents',
        minutes: 15
      },
      submit: {
        line: "Everything's in. Submit your profile and our team will review it.",
        button: 'Submit for review',
        minutes: 2
      },
      vetting: {
        line: 'Ask two helpers, or a family and a helper, to vouch for you, or meet our team on a short video call.',
        button: 'Ask for vouches',
        minutes: 5
      },
      payouts: {
        line: 'Add your bank details so you can be paid for your work.',
        button: 'Set up payouts',
        minutes: 10
      }
    }
  },

  reminders: {
    family: {
      first: {
        subject: "You're one step closer to finding a helper",
        preview: "Here's what's left on your Poppynz profile.",
        body: [
          { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
          {
            count: 'done_count',
            zero: 'Thanks for starting your Poppynz profile.',
            one: "Thanks for starting your Poppynz profile. You've finished {done_count} of {total_count} steps.",
            other:
              "Thanks for starting your Poppynz profile. You've finished {done_count} of {total_count} steps."
          },
          'Your next step: {step_line}',
          '[{button}]',
          {
            count: 'minutes',
            one: 'It takes about a minute.',
            other: 'It takes about {minutes} minutes.'
          }
        ]
      },
      second: {
        subject: "Helpers near you can't see your family yet",
        preview: {
          count: 'remaining',
          one: "One step is left before you're visible.",
          other: "{remaining} steps are left before you're visible."
        },
        body: [
          { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
          'On Poppynz, safety runs both ways. Every helper is identity- and background-checked, and helpers only see families who have completed their safety check too.',
          "Your profile isn't visible yet. Your next step: {step_line}",
          '[{button}]',
          'Questions? Just reply to this email.'
        ]
      },
      last: {
        subject: 'Still looking for help at home?',
        preview: 'Your profile is saved and waiting.',
        body: [
          { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
          'Your Poppynz profile is saved, so you can pick up right where you left off.',
          'Your next step: {step_line}',
          '[{button}]',
          "If now isn't the right time, no problem. We won't send more reminders, and your profile will be here when you're ready."
        ]
      }
    },
    'service-provider': {
      first: {
        subject: {
          count: 'percent',
          zero: 'Finish your Poppynz profile',
          one: 'Your Poppynz profile is {percent}% ready',
          other: 'Your Poppynz profile is {percent}% ready'
        },
        preview: 'Finish it and families nearby can start finding you.',
        body: [
          { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
          {
            count: 'percent',
            zero: 'Once your profile is approved, families near you can find you and send you requests.',
            one: "Your profile is {percent}% ready. Once it's approved, families near you can find you and send you requests.",
            other:
              "Your profile is {percent}% ready. Once it's approved, families near you can find you and send you requests."
          },
          'Your next step: {step_line}',
          '[{button}]'
        ]
      },
      second: {
        subject: 'Families near you are looking for help',
        preview: {
          count: 'remaining',
          one: "You're one step away from being visible.",
          other: "You're {remaining} steps away from being visible."
        },
        body: [
          { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
          'Families on Poppynz only see helpers who are verified, which is why they trust the helpers they find here.',
          {
            count: 'remaining',
            one: "You're one step away. Your next step: {step_line}",
            other: "You're {remaining} steps away. Your next step: {step_line}"
          },
          '[{button}]',
          "Stuck on a document? Reply to this email and we'll help."
        ]
      },
      last: {
        subject: 'Your Poppynz profile is waiting for you',
        preview: 'Pick up right where you left off.',
        body: [
          { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
          "Everything you've added is saved. Your next step: {step_line}",
          '[{button}]',
          "This is our last reminder. Your profile will be here whenever you're ready."
        ]
      },
      ready: {
        subject: "You're ready — submit your profile for review",
        preview: 'One click and our team takes it from here.',
        body: [
          { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
          'Your profile, documents and services are all in. The last step is to submit them for review.',
          '[{button}]',
          "We'll email you as soon as the review is done."
        ]
      }
    }
  },

  documentRejected: {
    subject: 'Action needed: please re-upload your {doc_name}',
    preview: '{reason_short}',
    body: [
      { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
      "We reviewed your {doc_name} and couldn't accept it.",
      'Why: {reason_line}',
      '[Upload a new {doc_name}]',
      'Your other documents are still on file, so you only need to replace this one. Reply to this email if you have questions.'
    ]
  },

  // The Documents page shows the same sentences (apps/web messages
  // `doc_rejection_*`): change both together.
  rejectionReasons: {
    unreadable: {
      line: 'The image is blurry or cut off. Please upload a clear photo or scan showing all four corners.',
      short: 'The image is blurry or cut off.'
    },
    expired: {
      line: 'This document has expired. Please upload a current one.',
      short: 'This document has expired.'
    },
    wrong_document: {
      line: "This isn't the document we need. We're looking for your {doc_name}.",
      short: "This isn't the document we need."
    },
    name_mismatch: {
      line: "The name on this document doesn't match your profile. Please check your profile name or upload a matching document.",
      short: "The name on this document doesn't match your profile."
    },
    too_old: {
      line: 'Record checks must be issued within the last {months} months. Please upload a newer one.',
      short: 'Record checks must be issued within the last {months} months.'
    }
  },

  documentAccepted: {
    subject: {
      count: 'doc_count',
      one: 'Your {doc_name} has been verified',
      other: '{doc_count} of your documents have been verified'
    },
    preview: '{remaining_text}',
    body: [
      { if: 'first_name', then: 'Hi {first_name},', else: 'Hi,' },
      {
        count: 'doc_count',
        one: 'Good news: your {doc_name} has been verified.',
        other: 'Good news: your {doc_name} have been verified.'
      },
      '{remaining_text}',
      '[{button}]'
    ],
    remaining: {
      next: 'Next: {step_line}',
      final_review: 'That was your last document, so your profile is ready for final review.',
      in_review: "We're still reviewing your other documents.",
      approved: "Your profile is already approved, so there's nothing else you need to do."
    },
    button: 'Open my profile'
  }
};

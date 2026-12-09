/**
 * The page each getting-started step is done on, keyed by the journey's step
 * keys (`@repo/onboarding`'s onboarding-journey.ts). The app's card
 * (apps/web `stepHref`, checked against this table by a test) and the
 * onboarding mails both link here, so they always open the same page.
 *
 * No imports: the web app reads it too.
 */
export const journeyStepPaths = {
  family: {
    profile: '/family/profile',
    needs: '/family/needs',
    safety_verification: '/family/verification',
    submit: '/family/approval',
    approval: '/family/approval'
  },
  'service-provider': {
    profile: '/service-provider/profile',
    services: '/service-provider/services',
    documents: '/service-provider/verification',
    // Asking for vouches and booking the call live on Verification, and so
    // does the review section with its submit button.
    vetting: '/service-provider/verification#vouches',
    submit: '/service-provider/verification#review',
    approval: '/service-provider/verification#review',
    payouts: '/service-provider/payouts'
  }
} as const;

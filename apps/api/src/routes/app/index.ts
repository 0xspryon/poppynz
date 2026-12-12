import { Hono } from 'hono';
import { signupRoute } from './auth/signup/signup';
import { signinRoute } from './auth/signin/signin';
import { verifyCodeRoute } from './auth/verify-code/verify-code';
import { mountedDevInboxRoute } from './auth/dev-inbox/dev-inbox';
import type { HonoEnv } from '../../app-env';
import { profileRoute } from './me/profile';
import { onboardingRoute } from './me/onboarding';
import { approvalRoute } from './approval/approval';
import { billingRoute } from './billing/billing';
import { unsubscribeRoute } from './unsubscribe/unsubscribe';
import { adminDaycareWaitlistRoute, daycareWaitlistRoute } from './daycare-waitlist/daycare-waitlist';
import { adminGiftPledgesRoute, giftPledgesRoute } from './gift-pledges/gift-pledges';
import { adminPointsRoute, pointsRoute } from './points/points';
import { uploadRoute } from './uploads/upload';
import { servicesOfferedRoute } from './me/services-offered';
import { servicesNeededRoute } from './me/services-needed';
import { kycDocsRoute } from './kyc-docs/kyc-docs';
import { approvalRequestsRoute } from './approval-requests/approval-requests';
import { adminApprovalRequestsRoute } from './admin/approval-requests';
import { adminKycDocsRoute } from './admin/kyc-docs';
import { geocodingRoute } from './geocoding/geocoding';
import { providersRoute } from './providers/providers';
import { familiesRoute } from './families/families';
import { adminProviderSearchRoute } from './admin/provider-search';
import { adminFamilySearchRoute } from './admin/family-search';
import { serviceCatalogueRoute } from './service-catalogue/service-catalogue';
import { adminServiceCatalogueRoute } from './admin/service-catalogue';
import { adminServicesOfferedRoute } from './admin/services-offered';
import { adminUsersRoute } from './admin/users';
import { adminOnboardingRoute } from './admin/onboarding';
import { adminMajordomoRoute, majordomoRoute } from './majordomo/majordomo';
import { ratingsRoute } from './ratings/ratings';
import { adminUserSearchesRoute } from './admin/user-searches';
import { userSearchesRoute } from './user-searches/user-searches';
import { adminCredibledSettingsRoute } from './admin/credibled-settings';
import { adminSafetyVerificationsRoute } from './admin/safety-verifications';
import { safetyVerificationRoute } from './safety-verification/safety-verification';
import { referralsRoute } from './referrals/referrals';
import { vouchesRoute } from './vouches/vouches';
import { adminVouchesRoute } from './admin/vouches';
import { helperVettingRoute } from './helper-vetting/helper-vetting';
import { contractsRoute } from './contracts/contracts';
import { payoutsRoute } from './payouts/payouts';
import { taxRoute } from './tax/tax';
import { conversationsRoute } from './conversations/conversations';
import { notificationsRoute } from './notifications/notifications';
import { tcsRoute } from './tcs/tcs';
import { meTcsRoute } from './me/tcs';
import { adminTcsRoute } from './admin/tcs';
import { adminSessionDisputesRoute } from './admin/session-disputes';
import { adminMoneyRoute } from './admin/money';
import { accountantRoute } from './accountant/accountant';
import { adminCardDisputesRoute } from './admin/card-disputes';
import { adminCapabilitiesRoute, mountedBillingClockRoute } from './admin/billing-clock';

export const appRoutes = new Hono<HonoEnv>()
  .route('/auth', signupRoute)
  .route('/auth', signinRoute)
  .route('/auth', verifyCodeRoute)
  .route('/auth', mountedDevInboxRoute())
  .route('/me/profile', profileRoute)
  .route('/me/onboarding', onboardingRoute)
  .route('/me/services-offered', servicesOfferedRoute)
  .route('/me/services-needed', servicesNeededRoute)
  .route('/me/tcs', meTcsRoute)
  .route('/tcs', tcsRoute)
  .route('/admin/tcs', adminTcsRoute)
  .route('/kyc-docs', kycDocsRoute)
  .route('/approval-requests', approvalRequestsRoute)
  .route('/approvals', approvalRoute)
  .route('/admin/approval-requests', adminApprovalRequestsRoute)
  .route('/admin/kyc-docs', adminKycDocsRoute)
  .route('/admin/provider-search', adminProviderSearchRoute)
  .route('/admin/family-search', adminFamilySearchRoute)
  .route('/service-catalogue', serviceCatalogueRoute)
  .route('/admin/service-catalogue', adminServiceCatalogueRoute)
  .route('/admin/services-offered', adminServicesOfferedRoute)
  .route('/admin/users', adminUsersRoute)
  .route('/admin/onboarding', adminOnboardingRoute)
  .route('/admin/majordomo', adminMajordomoRoute)
  .route('/majordomo', majordomoRoute)
  .route('/ratings', ratingsRoute)
  .route('/admin/user-searches', adminUserSearchesRoute)
  .route('/user-searches', userSearchesRoute)
  .route('/safety-verification', safetyVerificationRoute)
  .route('/billing', billingRoute)
  .route('/admin/safety-verifications', adminSafetyVerificationsRoute)
  .route('/admin/credibled-settings', adminCredibledSettingsRoute)
  .route('/referrals', referralsRoute)
  .route('/vouches', vouchesRoute)
  .route('/admin/vouches', adminVouchesRoute)
  .route('/helper-vetting', helperVettingRoute)
  .route('/contracts', contractsRoute)
  .route('/admin/session-disputes', adminSessionDisputesRoute)
  .route('/admin/money', adminMoneyRoute)
  .route('/admin/card-disputes', adminCardDisputesRoute)
  // Staging UAT: the billing fast-forward (mounted only when switched on).
  .route('/admin/capabilities', adminCapabilitiesRoute)
  .route('/admin/billing-clock', mountedBillingClockRoute())
  .route('/payouts', payoutsRoute)
  .route('/tax', taxRoute)
  .route('/accountant', accountantRoute)
  .route('/conversations', conversationsRoute)
  .route('/notifications', notificationsRoute)
  .route('/providers', providersRoute)
  .route('/families', familiesRoute)
  .route('/geocoding', geocodingRoute)
  .route('/unsubscribe', unsubscribeRoute)
  .route('/daycare-waitlist', daycareWaitlistRoute)
  .route('/admin/daycare-waitlist', adminDaycareWaitlistRoute)
  .route('/gift-pledges', giftPledgesRoute)
  .route('/admin/gift-pledges', adminGiftPledgesRoute)
  .route('/points', pointsRoute)
  .route('/admin/points', adminPointsRoute)
  .route('/uploads', uploadRoute);

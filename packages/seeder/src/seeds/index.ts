import type { Seed } from '../types';
import { adminUsers } from './0000_admin_users';
import { kycDocumentTypes } from './0001_kyc_document_types';
import { serviceCatalogue } from './0002_service_catalogue';
import { tcDocuments } from './0003_tc_documents';
import { taxConfig } from './0004_tax_config';
import { uatCatalogueAndScreening } from './0005_uat_catalogue_and_screening';
import { devAccountant } from './0006_dev_accountant';
import { serviceAgreement } from './0007_service_agreement';
import { serviceAgreementV2 } from './0008_service_agreement_v2';
import { termsOfServiceV2 } from './0009_terms_of_service_v2';
import { serviceAgreementV3 } from './0010_service_agreement_v3';
import { removeReviewNotes } from './0011_remove_review_notes';
import { removeReviewWording } from './0012_remove_review_wording';
import { respiteCareService } from './0013_respite_care_service';
import { termsLateCancellation25 } from './0014_terms_late_cancellation_25';
import { reportReviewWordingDrafts } from './0015_report_review_wording_drafts';
// <seed:new-imports> — `bun run seed:new` inserts above; keep this marker.

/**
 * Append-only, ordered registry. Scaffold a new seed with
 * `bun run seed:new <description>` — it creates `src/seeds/NNNN_description.ts`
 * and registers it here. Applied seeds are tracked per-database and never
 * re-run, so never rename or delete one that has run anywhere.
 */
export const seeds: ReadonlyArray<Seed> = [
  adminUsers,
  kycDocumentTypes,
  serviceCatalogue,
  tcDocuments,
  taxConfig,
  uatCatalogueAndScreening,
  devAccountant,
  serviceAgreement,
  serviceAgreementV2,
  termsOfServiceV2,
  serviceAgreementV3,
  removeReviewNotes,
  removeReviewWording,
  respiteCareService,
  termsLateCancellation25,
  reportReviewWordingDrafts
  // <seed:new-entries> — `bun run seed:new` inserts above; keep this marker.
];

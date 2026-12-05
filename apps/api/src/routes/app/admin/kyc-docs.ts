import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import {
  attachAdminKycDocumentHandler,
  createAdminKycUploadUrlHandler,
  getAdminKycDocumentFileUrlHandler,
  reviewAdminKycDocumentHandler,
  updateAdminKycDocumentHandler
} from '../kyc-docs/kyc-docs.handler';

export const adminKycDocsRoute = new Hono<HonoEnv>()
  // Attach a document for an applicant: presign into their folder, then record
  // it as approved by the admin.
  .post('/upload-url', (c) => createAdminKycUploadUrlHandler(c))
  .post('/', (c) => attachAdminKycDocumentHandler(c))
  .get('/:id/file-url', (c) => getAdminKycDocumentFileUrlHandler(c))
  .patch('/:id', (c) => updateAdminKycDocumentHandler(c))
  .post('/:id/review', (c) => reviewAdminKycDocumentHandler(c));

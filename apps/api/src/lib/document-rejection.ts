import { UserRepo } from '@repo/db';
import { documentRejectionReason, type DocumentRejectionCode } from '@repo/mail';
import { Effect } from 'effect';
import { userMailLocale } from './mail-locale';
import { Mailer, sendMailBestEffort } from './mailer';

type Rejection = {
  code: DocumentRejectionCode | null;
  /** The admin's own words. */
  text: string;
  documentName: string;
  validityMonths: number;
};

/** The reason stored with a rejection: the ready-made sentence for the picked
 * code, in English, or the admin's words. Empty when neither says why. */
export const storedRejectionReason = (rejection: Rejection) =>
  documentRejectionReason({ ...rejection, locale: 'en' }).trim();

/** Asks an applicant to upload a rejected document again. Best effort: the
 * decision stands whether or not the mail goes out. */
export const mailDocumentRejected = (
  input: Rejection & { userId: string; role: 'family' | 'service-provider'; uiOrigin: string }
) =>
  sendMailBestEffort(
    'document rejected',
    Effect.gen(function* () {
      const users = yield* UserRepo;
      const mailer = yield* Mailer;
      const applicant = yield* users.findById(input.userId);
      const banned =
        applicant.banned && (!applicant.banExpires || applicant.banExpires > new Date());
      if (banned) return;
      yield* mailer.sendDocumentRejected({
        email: applicant.email,
        name: applicant.name || null,
        role: input.role,
        documentName: input.documentName,
        code: input.code,
        reason: input.text,
        validityMonths: input.validityMonths,
        uiOrigin: input.uiOrigin,
        locale: yield* userMailLocale(input.userId)
      });
    })
  );

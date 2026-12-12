import { desc, eq, isNull } from 'drizzle-orm';
import { tcDocument, tcDocumentVersion } from '@repo/db/schema';
import type { Seed } from '../types';
import { withoutReviewWording } from './0012_remove_review_wording';

type Version = { locale: string; version: number; publishedAt: Date | null; content: string };

/**
 * Languages of one document that seeds 0011 and 0012 passed over because an
 * unpublished draft was open, and that still say "pending legal review":
 * in the version people sign now (`published`), in the draft, or both.
 */
export const reviewWordingBehindDrafts = (versions: ReadonlyArray<Version>) => {
  const found: Array<{ locale: string; published: boolean; draft: boolean }> = [];
  for (const locale of new Set(versions.map((row) => row.locale))) {
    const ofLocale = versions
      .filter((row) => row.locale === locale)
      .sort((a, b) => b.version - a.version);
    const newest = ofLocale[0];
    if (!newest || newest.publishedAt !== null) continue;
    const live = ofLocale.find((row) => row.publishedAt !== null);
    const published = live !== undefined && withoutReviewWording(live.content) !== null;
    const draft = withoutReviewWording(newest.content) !== null;
    if (published || draft) found.push({ locale, published, draft });
  }
  return found;
};

/**
 * Seeds 0011 and 0012 skip a document whose newest version is an unpublished
 * draft, and said nothing. Where that left "pending legal review" wording in
 * place, this says so. It changes nothing: the draft is an admin's work, and
 * publishing around it would bury it. An admin removes the line in the draft
 * and publishes it (Admin -> T&Cs).
 */
export const reportReviewWordingDrafts: Seed = {
  name: '0015_report_review_wording_drafts',
  run: async (db) => {
    const documents = await db
      .select({ id: tcDocument.id, slug: tcDocument.slug })
      .from(tcDocument)
      .where(isNull(tcDocument.deletedAt));
    let reported = 0;
    for (const document of documents) {
      const versions = await db
        .select()
        .from(tcDocumentVersion)
        .where(eq(tcDocumentVersion.documentId, document.id))
        .orderBy(desc(tcDocumentVersion.version));
      for (const { locale, published, draft } of reviewWordingBehindDrafts(versions)) {
        reported += 1;
        const where = [published ? 'the published version' : null, draft ? 'the open draft' : null]
          .filter(Boolean)
          .join(' and ');
        console.warn(
          `[seed] 0015_report_review_wording_drafts: ACTION NEEDED: ${document.slug} (${locale}) still says "pending legal review" in ${where}. An unpublished draft is open, so nothing was changed. Remove the line in the draft and publish it in Admin -> T&Cs.`
        );
      }
    }
    if (reported === 0) {
      console.log(
        '[seed] 0015_report_review_wording_drafts: no review wording behind open drafts.'
      );
    }
  }
};

import { and, desc, eq, isNull } from 'drizzle-orm';
import { tcDocument, tcDocumentVersion } from '@repo/db/schema';
import type { Seed } from '../types';

/** Lines that say a document is unreviewed, however an admin worded them. */
const REVIEW_LINE = /legal review|reviewed by a lawyer|révision juridique|examen juridique/i;
/** "(Draft — pending legal review)" and the like in a title. */
const REVIEW_TITLE = /\s*[([][^)\]]*(legal review|révision juridique|examen juridique)[^)\]]*[)\]]/i;

/** The text without review lines, or null when it has none. */
export const withoutReviewWording = (content: string): string | null => {
  const lines = content.replaceAll('\r\n', '\n').split('\n');
  if (!lines.some((line) => REVIEW_LINE.test(line))) return null;
  const kept = lines.filter((line) => !REVIEW_LINE.test(line));
  // A removed note often leaves blank lines at the top; drop them.
  while (kept.length > 0 && kept[0]!.trim() === '') kept.shift();
  return kept.join('\n').replace(/\n{3,}/g, '\n\n');
};

export const withoutReviewTitleWording = (title: string): string | null =>
  REVIEW_TITLE.test(title) ? title.replace(REVIEW_TITLE, '').trim() : null;

/**
 * Kay, 2026-12-11, second pass: staging's agreement was edited, so seed 0011's
 * exact match found nothing. For every live document, in every language,
 * publish the next version without any line that calls it unreviewed, and
 * clean the title. Wording is otherwise unchanged; signed contracts keep the
 * text they signed.
 */
export const removeReviewWording: Seed = {
  name: '0012_remove_review_wording',
  run: async (db) => {
    const documents = await db
      .select({ id: tcDocument.id, slug: tcDocument.slug, title: tcDocument.title })
      .from(tcDocument)
      .where(isNull(tcDocument.deletedAt));
    for (const document of documents) {
      const title = withoutReviewTitleWording(document.title);
      if (title !== null) {
        await db.update(tcDocument).set({ title }).where(eq(tcDocument.id, document.id));
        console.log(`[seed] 0012_remove_review_wording: renamed ${document.slug} to "${title}".`);
      }
      const versions = await db
        .select()
        .from(tcDocumentVersion)
        .where(eq(tcDocumentVersion.documentId, document.id))
        .orderBy(desc(tcDocumentVersion.version));
      for (const locale of new Set(versions.map((row) => row.locale))) {
        const newest = versions.find((row) => row.locale === locale);
        if (!newest || newest.publishedAt === null) continue;
        const content = withoutReviewWording(newest.content);
        if (content === null) continue;
        await db.insert(tcDocumentVersion).values({
          documentId: document.id,
          locale,
          version: newest.version + 1,
          description: 'Removes the review note; wording otherwise unchanged',
          content,
          checkboxLabel: newest.checkboxLabel,
          publishedAt: new Date()
        });
        console.log(
          `[seed] 0012_remove_review_wording: published ${document.slug} (${locale}) version ${newest.version + 1} without the review note.`
        );
      }
    }
  }
};

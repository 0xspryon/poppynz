import { and, desc, eq, isNull } from 'drizzle-orm';
import { tcDocument, tcDocumentVersion } from '@repo/db/schema';
import type { Seed } from '../types';

/** The note seeds 0007 and 0008 put at the top of the default agreement. */
const REVIEW_NOTE = /^> \*\*Draft — pending legal review\.\*\*[^\n]*\n+/m;
const REVIEW_TITLE = /\s*\(Draft — pending legal review\)/;

/** The text without the review note, or null when there is none to remove. */
export const withoutReviewNote = (content: string): string | null => {
  const text = content.replaceAll('\r\n', '\n');
  return REVIEW_NOTE.test(text) ? text.replace(REVIEW_NOTE, '') : null;
};

export const withoutReviewTitle = (title: string): string | null =>
  REVIEW_TITLE.test(title) ? title.replace(REVIEW_TITLE, '') : null;

/**
 * Kay, 2026-12-11: nothing families or helpers sign may say "pending legal
 * review". For every live document whose newest published English version
 * still carries the note, publish the next version with only that note
 * removed, keeping any edits an admin made; and drop the note from titles.
 * Signed contracts keep the text they signed.
 */
export const removeReviewNotes: Seed = {
  name: '0011_remove_review_notes',
  run: async (db) => {
    const documents = await db
      .select({ id: tcDocument.id, slug: tcDocument.slug, title: tcDocument.title })
      .from(tcDocument)
      .where(isNull(tcDocument.deletedAt));
    for (const document of documents) {
      const title = withoutReviewTitle(document.title);
      if (title !== null) {
        await db.update(tcDocument).set({ title }).where(eq(tcDocument.id, document.id));
        console.log(`[seed] 0011_remove_review_notes: renamed ${document.slug} to "${title}".`);
      }
      const [newest] = await db
        .select()
        .from(tcDocumentVersion)
        .where(and(eq(tcDocumentVersion.documentId, document.id), eq(tcDocumentVersion.locale, 'en')))
        .orderBy(desc(tcDocumentVersion.version))
        .limit(1);
      if (!newest || newest.publishedAt === null) continue;
      const content = withoutReviewNote(newest.content);
      if (content === null) continue;
      await db.insert(tcDocumentVersion).values({
        documentId: document.id,
        locale: 'en',
        version: newest.version + 1,
        description: 'Removes the "pending legal review" note; wording otherwise unchanged',
        content,
        checkboxLabel: newest.checkboxLabel,
        publishedAt: new Date()
      });
      console.log(
        `[seed] 0011_remove_review_notes: published ${document.slug} version ${newest.version + 1} without the review note.`
      );
    }
  }
};

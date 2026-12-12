import { and, desc, eq, isNull } from 'drizzle-orm';
import { tcDocument, tcDocumentVersion } from '@repo/db/schema';
import type { Seed } from '../types';
import { TERMS_SLUG } from './0009_terms_of_service_v2';

/**
 * Clause 10.2 as billing applies it (packages/billing, session-money): a late
 * cancellation pays the helper 25% of the cancelled care
 * (CONTRACT_LATE_CANCELLATION_HELPER_BPS, default 2500) and refunds the family
 * everything else, the whole Family Service Fee included.
 */
export const LATE_CANCELLATION_CLAUSE =
  '**10.2** Client cancellation less than 24 hours before the scheduled start time: the Client will receive a refund equal to 75% of the Caregiver Charges and the full associated Family Service Fee, with applicable taxes adjusted. The remaining 25% of the Caregiver Charges is the late-cancellation charge and is paid to the Mom Helper as compensation.';

/** Clause 10.2 as the Terms have published it so far: 80% back, 20% kept. */
const OLD_CLAUSE = /^\*\*10\.2\*\*[^\n]*\b80%[^\n]*\b20%[^\n]*$/m;

/**
 * The Terms with clause 10.2 saying 25%, or null when the clause is not the
 * 80%/20% one (already changed, or reworded by an admin).
 */
export const withLateCancellation25 = (content: string): string | null => {
  const text = content.replaceAll('\r\n', '\n');
  return OLD_CLAUSE.test(text) ? text.replace(OLD_CLAUSE, LATE_CANCELLATION_CLAUSE) : null;
};

/**
 * Springfield, 2026-12-12: the Terms said a late cancellation costs 20%, the
 * billing code charges 25%; 25% is the rule. Publishes the next English
 * version of the Terms with only clause 10.2 changed. Like every new Terms
 * version, members are asked to accept it at their next sign-in (25.3).
 * Skipped, with a log line, when a draft is open or the clause was reworded:
 * the worker's Terms drift check keeps reporting the mismatch until an admin
 * settles it in Admin -> T&Cs. Translations are left alone: English is the
 * authoritative text.
 */
export const termsLateCancellation25: Seed = {
  name: '0014_terms_late_cancellation_25',
  run: async (db) => {
    const skip = (reason: string) =>
      console.log(`[seed] 0014_terms_late_cancellation_25 skipped: ${reason}.`);
    const [document] = await db
      .select({ id: tcDocument.id })
      .from(tcDocument)
      .where(and(eq(tcDocument.slug, TERMS_SLUG), isNull(tcDocument.deletedAt)))
      .limit(1);
    if (!document) return skip('no live Terms of Service');
    const [newest] = await db
      .select()
      .from(tcDocumentVersion)
      .where(and(eq(tcDocumentVersion.documentId, document.id), eq(tcDocumentVersion.locale, 'en')))
      .orderBy(desc(tcDocumentVersion.version))
      .limit(1);
    if (!newest) return skip('the Terms have no English version');
    if (newest.publishedAt === null) return skip('an unpublished draft is open in Admin -> T&Cs');
    const content = withLateCancellation25(newest.content);
    if (content === null) return skip('clause 10.2 is not the 80%/20% wording');
    await db.insert(tcDocumentVersion).values({
      documentId: document.id,
      locale: 'en',
      version: newest.version + 1,
      description: 'Late cancellation (10.2): 25% of the care charges, paid to the Mom Helper',
      content,
      checkboxLabel: newest.checkboxLabel,
      publishedAt: new Date()
    });
    console.log(
      `[seed] 0014_terms_late_cancellation_25 published version ${newest.version + 1} of the Terms of Service.`
    );
  }
};

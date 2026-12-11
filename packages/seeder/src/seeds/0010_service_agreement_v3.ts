import { readFile } from 'node:fs/promises';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { tcDocument, tcDocumentVersion } from '@repo/db/schema';
import type { Seed } from '../types';
import { SERVICE_AGREEMENT_SLUG } from './0007_service_agreement';
import { SEEDED_V1_SHA256, sha256 } from './0008_service_agreement_v2';

export const serviceAgreementV3Content = () =>
  readFile(new URL('./content/service_agreement_v3.md', import.meta.url), 'utf8');

export const SERVICE_AGREEMENT_TITLE = 'Service Agreement';
/** The title seed 0007 gave the document. */
export const SEEDED_DRAFT_TITLE = 'Service Agreement (Draft — pending legal review)';
export const SERVICE_AGREEMENT_V3_DESCRIPTION = 'Default template v3, final wording';

/** The texts seed 0008 has published as v2 (sha-256 of the LF text). */
export const SEEDED_V2_SHA256: ReadonlySet<string> = new Set([
  '753b46d772567e7932e431204761b45a3c86c64f49fb2f12eaaa7c62e873b7e7'
]);

const lf = (text: string) => text.replaceAll('\r\n', '\n');

type VersionRow = { locale: string; version: number; content: string; publishedAt: Date | null };

/**
 * Publish v3 only over a seeded default (v1 or v2) nobody has edited: the
 * newest English version is published and is one of the seeded texts. An
 * admin-edited agreement is never overwritten (logged and skipped).
 */
export const decideServiceAgreementV3 = (
  document: { id: string } | null,
  versions: ReadonlyArray<VersionRow>
): { publish: true; version: number } | { publish: false; reason: string } => {
  if (document === null) return { publish: false, reason: 'no live service agreement' };
  const [newest] = versions
    .filter((row) => row.locale === 'en')
    .sort((a, b) => b.version - a.version);
  if (!newest) return { publish: false, reason: 'the agreement has no English version' };
  if (newest.publishedAt === null) {
    return { publish: false, reason: 'an unpublished draft is open in Admin -> T&Cs' };
  }
  const hash = sha256(lf(newest.content));
  if (!SEEDED_V2_SHA256.has(hash) && !SEEDED_V1_SHA256.has(hash)) {
    return { publish: false, reason: 'the live agreement was edited by an admin' };
  }
  return { publish: true, version: newest.version + 1 };
};

/**
 * Kay, 2026-12-11: the agreement families and helpers sign drops the
 * "Draft — pending legal review" note and title. Same clauses as v2.
 * Contracts already signed keep the text they signed; new signatures use v3.
 */
export const serviceAgreementV3: Seed = {
  name: '0010_service_agreement_v3',
  run: async (db) => {
    const [document] = await db
      .select({ id: tcDocument.id, title: tcDocument.title })
      .from(tcDocument)
      .where(and(eq(tcDocument.slug, SERVICE_AGREEMENT_SLUG), isNull(tcDocument.deletedAt)))
      .limit(1);
    if (document?.title === SEEDED_DRAFT_TITLE) {
      await db
        .update(tcDocument)
        .set({ title: SERVICE_AGREEMENT_TITLE })
        .where(eq(tcDocument.id, document.id));
      console.log('[seed] 0010_service_agreement_v3 renamed the agreement to "Service Agreement".');
    }
    const versions = document
      ? await db
          .select({
            locale: tcDocumentVersion.locale,
            version: tcDocumentVersion.version,
            content: tcDocumentVersion.content,
            publishedAt: tcDocumentVersion.publishedAt
          })
          .from(tcDocumentVersion)
          .where(eq(tcDocumentVersion.documentId, document.id))
          .orderBy(desc(tcDocumentVersion.version))
      : [];
    const decision = decideServiceAgreementV3(document ?? null, versions);
    if (!decision.publish) {
      console.log(`[seed] 0010_service_agreement_v3 skipped: ${decision.reason}.`);
      return;
    }
    await db.insert(tcDocumentVersion).values({
      documentId: document!.id,
      locale: 'en',
      version: decision.version,
      description: SERVICE_AGREEMENT_V3_DESCRIPTION,
      content: await serviceAgreementV3Content(),
      checkboxLabel: 'I have read and agree to this Service Agreement.',
      publishedAt: new Date()
    });
    console.log(
      `[seed] 0010_service_agreement_v3 published version ${decision.version} of the service agreement.`
    );
  }
};

import { readFile } from 'node:fs/promises';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { tcDocument, tcDocumentVersion } from '@repo/db/schema';
import type { Seed } from '../types';
import { sha256 } from './0008_service_agreement_v2';

export const TERMS_SLUG = 'terms_of_service';

export const termsV2Content = () =>
  readFile(new URL('./content/terms_of_service_v2.md', import.meta.url), 'utf8');

export const TERMS_V2_DESCRIPTION =
  'Adds the Eight Arms Club rewards program (section 28, Hugs) and off-platform dealings (27.7)';

/** Every text seed 0003 has ever published as the Terms (sha-256 of the LF text). */
export const SEEDED_TERMS_SHA256: ReadonlySet<string> = new Set([
  '799d22a912583602c8593b5b98a9fca6e960d8755fb211678dd717327ea12872',
  '7ba5e200b681b4c9a93a40bdc960b0b5898f7e057b5601473269dcfc0f00e509',
  '8e9aaf326e3744ccab8abc331a8925c770634950d632a828182bae4ed6aff7cb',
  '92d3591693b1066bee8f850b4054ac3f722162d330930fc85dfb13c97a0bec75'
]);

type VersionRow = { locale: string; version: number; content: string; publishedAt: Date | null };

/**
 * Publish v2 only over the seeded Terms nobody has edited: the newest English
 * version is published, is one of the seeded texts, and no unpublished draft
 * sits above it. An admin-edited Terms is never overwritten (logged and
 * skipped; the admin pastes the new sections in Admin -> T&Cs instead).
 */
export const decideTermsV2 = (
  document: { id: string } | null,
  versions: ReadonlyArray<VersionRow>
): { publish: true; version: number } | { publish: false; reason: string } => {
  if (document === null) return { publish: false, reason: 'no live Terms of Service' };
  const english = versions.filter((row) => row.locale === 'en');
  const [newest] = [...english].sort((a, b) => b.version - a.version);
  if (!newest) return { publish: false, reason: 'the Terms have no English version' };
  if (newest.publishedAt === null) {
    return { publish: false, reason: 'an unpublished draft is open in Admin -> T&Cs' };
  }
  if (!SEEDED_TERMS_SHA256.has(sha256(newest.content.replaceAll('\r\n', '\n')))) {
    return { publish: false, reason: 'the live Terms text was edited by an admin' };
  }
  return { publish: true, version: newest.version + 1 };
};

/**
 * Terms of Service v2 (Kay, 2026-12-11): the Eight Arms Club section and
 * clause 27.7. Publishing a new version asks every member to accept it at
 * their next sign-in (the acceptance gate), as section 25.3 allows.
 */
export const termsOfServiceV2: Seed = {
  name: '0009_terms_of_service_v2',
  run: async (db) => {
    const [document] = await db
      .select({ id: tcDocument.id })
      .from(tcDocument)
      .where(and(eq(tcDocument.slug, TERMS_SLUG), isNull(tcDocument.deletedAt)))
      .limit(1);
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
    const decision = decideTermsV2(document ?? null, versions);
    if (!decision.publish) {
      console.log(`[seed] 0009_terms_of_service_v2 skipped: ${decision.reason}.`);
      return;
    }
    await db.insert(tcDocumentVersion).values({
      documentId: document!.id,
      locale: 'en',
      version: decision.version,
      description: TERMS_V2_DESCRIPTION,
      content: await termsV2Content(),
      checkboxLabel:
        'I have read and agree to the Poppynz Terms of Service, Payment and Cancellation Policy, and Privacy Policy.',
      publishedAt: new Date()
    });
    console.log(
      `[seed] 0009_terms_of_service_v2 published version ${decision.version} of the Terms of Service.`
    );
  }
};

import { describe, expect, it } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { sha256 } from './0008_service_agreement_v2';
import { decideTermsV2, SEEDED_TERMS_SHA256, termsV2Content } from './0009_terms_of_service_v2';

const published = new Date('2026-12-01T12:00:00.000Z');
const v1 = () => readFile(new URL('./content/terms_of_service.md', import.meta.url), 'utf8');

describe('0009 Terms of Service v2', () => {
  it('publishes the next version over the untouched seeded Terms', async () => {
    const text = await v1();
    expect(SEEDED_TERMS_SHA256.has(sha256(text.replaceAll('\r\n', '\n')))).toBe(true);
    expect(
      decideTermsV2({ id: 'doc' }, [{ locale: 'en', version: 1, content: text, publishedAt: published }])
    ).toEqual({ publish: true, version: 2 });
  });

  it('never overwrites Terms an admin edited or is drafting', async () => {
    const text = await v1();
    expect(
      decideTermsV2({ id: 'doc' }, [
        { locale: 'en', version: 1, content: `${text}\nOurs.`, publishedAt: published }
      ])
    ).toMatchObject({ publish: false });
    expect(
      decideTermsV2({ id: 'doc' }, [
        { locale: 'en', version: 1, content: text, publishedAt: published },
        { locale: 'en', version: 2, content: 'Draft', publishedAt: null }
      ])
    ).toMatchObject({ publish: false });
    expect(decideTermsV2(null, [])).toMatchObject({ publish: false });
  });

  it('has the Eight Arms Club and 27.7, renumbers Contact, and no review notes', async () => {
    const text = await termsV2Content();
    expect(text).toContain('# **28\\. Eight Arms Club (Rewards Program)**');
    expect(text).toContain('**27.7**');
    expect(text).toContain('# **29\\. Contact**');
    expect(text).toContain('**“Hugs”** means');
    expect(text).toContain('**Effective date:** December 11, 2026');
    expect(text).not.toMatch(/legal review|draft|pending legal/i);
  });
});

import { describe, expect, it } from 'bun:test';
import { agreementTemplateSchema, validateTemplate } from '@repo/db/agreement-template';
import { sha256, serviceAgreementV2Content } from './0008_service_agreement_v2';
import {
  decideServiceAgreementV3,
  SEEDED_V2_SHA256,
  serviceAgreementV3Content
} from './0010_service_agreement_v3';

const published = new Date('2026-12-01T12:00:00.000Z');
const lf = (text: string) => text.replaceAll('\r\n', '\n');

describe('0010 service agreement v3', () => {
  it('publishes the next version over the untouched seeded v2', async () => {
    const v2 = await serviceAgreementV2Content();
    expect(SEEDED_V2_SHA256.has(sha256(lf(v2)))).toBe(true);
    expect(
      decideServiceAgreementV3({ id: 'doc' }, [
        { locale: 'en', version: 1, content: 'old', publishedAt: published },
        { locale: 'en', version: 2, content: v2, publishedAt: published }
      ])
    ).toEqual({ publish: true, version: 3 });
  });

  it('never overwrites an agreement an admin edited or is drafting', async () => {
    const v2 = await serviceAgreementV2Content();
    expect(
      decideServiceAgreementV3({ id: 'doc' }, [
        { locale: 'en', version: 2, content: `${v2}\nOurs.`, publishedAt: published }
      ])
    ).toMatchObject({ publish: false });
    expect(
      decideServiceAgreementV3({ id: 'doc' }, [
        { locale: 'en', version: 2, content: v2, publishedAt: published },
        { locale: 'en', version: 3, content: 'Draft', publishedAt: null }
      ])
    ).toMatchObject({ publish: false });
  });

  it('is v2 without the review note, and still renders at signing', async () => {
    const v3 = lf(await serviceAgreementV3Content());
    expect(v3).not.toMatch(/legal review|lawyer|draft|placeholder/i);
    expect(lf(await serviceAgreementV2Content()).endsWith(v3)).toBe(true);
    expect(validateTemplate(v3, agreementTemplateSchema)).toEqual([]);
  });
});

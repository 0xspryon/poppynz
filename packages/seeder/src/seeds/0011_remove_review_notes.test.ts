import { describe, expect, it } from 'bun:test';
import { serviceAgreementV2Content } from './0008_service_agreement_v2';
import { serviceAgreementV3Content } from './0010_service_agreement_v3';
import { withoutReviewNote, withoutReviewTitle } from './0011_remove_review_notes';

const lf = (text: string) => text.replaceAll('\r\n', '\n');

describe('0011 remove review notes', () => {
  it('turns the seeded v2 into exactly the clean v3', async () => {
    expect(withoutReviewNote(await serviceAgreementV2Content())).toBe(
      lf(await serviceAgreementV3Content())
    );
  });

  it('keeps an admin edit while removing the note', async () => {
    const edited = `${await serviceAgreementV2Content()}\n## 12. Our own clause\n`;
    const clean = withoutReviewNote(edited)!;
    expect(clean).not.toContain('pending legal review');
    expect(clean).toContain('## 12. Our own clause');
  });

  it('leaves texts and titles without the note alone', () => {
    expect(withoutReviewNote('# Service Agreement\n\nText.')).toBeNull();
    expect(withoutReviewTitle('Service Agreement (Draft — pending legal review)')).toBe(
      'Service Agreement'
    );
    expect(withoutReviewTitle('Terms of Service and Payment Policy')).toBeNull();
  });
});

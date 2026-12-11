import { describe, expect, it } from 'bun:test';
import { serviceAgreementV2Content } from './0008_service_agreement_v2';
import { withoutReviewTitleWording, withoutReviewWording } from './0012_remove_review_wording';

describe('0012 remove review wording', () => {
  it('removes the seeded note and any reworded one, keeping everything else', async () => {
    const seeded = withoutReviewWording(await serviceAgreementV2Content())!;
    expect(seeded).not.toMatch(/legal review|lawyer/i);
    expect(seeded.startsWith('# Service Agreement')).toBe(true);
    const edited = '**Draft - pending legal review**\n\n# Our agreement\n\nClause one.\n';
    expect(withoutReviewWording(edited)).toBe('# Our agreement\n\nClause one.\n');
  });

  it('leaves clean texts and titles alone, and cleans titles that need it', () => {
    expect(withoutReviewWording('# Terms\n\nText.')).toBeNull();
    expect(withoutReviewTitleWording('Service Agreement (Draft — pending legal review)')).toBe(
      'Service Agreement'
    );
    expect(withoutReviewTitleWording('Service Agreement [draft, legal review pending]')).toBe(
      'Service Agreement'
    );
    expect(withoutReviewTitleWording('Terms of Service and Payment Policy')).toBeNull();
  });
});

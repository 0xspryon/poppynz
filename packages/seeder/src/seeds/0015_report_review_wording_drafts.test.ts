import { describe, expect, it } from 'bun:test';
import { reviewWordingBehindDrafts } from './0015_report_review_wording_drafts';

const noted = '**Draft - pending legal review**\n\n# Agreement\n\nClause.';
const clean = '# Agreement\n\nClause.';
const at = new Date('2026-12-01T00:00:00.000Z');

describe('0015 report review wording behind drafts', () => {
  it('reports a language whose open draft hid the wording from seeds 0011 and 0012', () => {
    expect(
      reviewWordingBehindDrafts([
        { locale: 'en', version: 1, publishedAt: at, content: noted },
        { locale: 'en', version: 2, publishedAt: null, content: noted },
        { locale: 'fr', version: 1, publishedAt: at, content: noted },
        { locale: 'fr', version: 2, publishedAt: null, content: clean }
      ])
    ).toEqual([
      { locale: 'en', published: true, draft: true },
      { locale: 'fr', published: true, draft: false }
    ]);
  });

  it('says nothing when no draft is open or nothing carries the wording', () => {
    expect(
      reviewWordingBehindDrafts([
        // No draft: seeds 0011 and 0012 dealt with it.
        { locale: 'en', version: 1, publishedAt: at, content: noted },
        // A draft, but clean on both sides.
        { locale: 'fr', version: 1, publishedAt: at, content: clean },
        { locale: 'fr', version: 2, publishedAt: null, content: clean }
      ])
    ).toEqual([]);
  });
});

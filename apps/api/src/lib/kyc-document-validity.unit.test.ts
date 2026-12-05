import { describe, expect, it } from 'vitest';
import { isCriminalRecordCheck, resolveDocumentValidity } from './kyc-document-validity';

const criminal = { credibledCheckTypeValue: 'request_enhanced_criminal_record_check' as const };
const international = {
  credibledCheckTypeValue: 'request_international_criminal_record_check' as const
};
const firstAid = { credibledCheckTypeValue: 'request_credential_verification' as const };

describe('isCriminalRecordCheck', () => {
  it('covers Canadian and international criminal checks only', () => {
    expect(isCriminalRecordCheck(criminal)).toBe(true);
    expect(isCriminalRecordCheck(international)).toBe(true);
    expect(isCriminalRecordCheck(firstAid)).toBe(false);
    expect(isCriminalRecordCheck({ credibledCheckTypeValue: null })).toBe(false);
  });
});

describe('resolveDocumentValidity', () => {
  const base = { validityMonths: 12, today: '2026-12-04' };

  it('passes other document types through untouched', () => {
    const expiry = new Date('2027-01-01T00:00:00.000Z');
    expect(
      resolveDocumentValidity({ ...base, type: firstAid, issuedOn: null, expiryDate: expiry })
    ).toEqual({ ok: true, expiryDate: expiry });
  });

  it('requires an issue date for a criminal check', () => {
    expect(
      resolveDocumentValidity({ ...base, type: criminal, issuedOn: null, expiryDate: null })
    ).toMatchObject({ ok: false });
  });

  it('sets the expiry from the issue date plus the window', () => {
    expect(
      resolveDocumentValidity({ ...base, type: criminal, issuedOn: '2026-12-03', expiryDate: null })
    ).toEqual({ ok: true, expiryDate: new Date('2027-12-03T00:00:00.000Z') });
  });

  it('refuses a check whose window has closed, including on the last day', () => {
    for (const issuedOn of ['2025-01-15', '2025-12-04']) {
      expect(
        resolveDocumentValidity({ ...base, type: criminal, issuedOn, expiryDate: null })
      ).toMatchObject({ ok: false });
    }
    expect(
      resolveDocumentValidity({ ...base, type: criminal, issuedOn: '2025-12-05', expiryDate: null })
    ).toMatchObject({ ok: true });
  });

  it('keeps an earlier expiry the applicant typed, never a later one', () => {
    const earlier = new Date('2027-03-01T00:00:00.000Z');
    expect(
      resolveDocumentValidity({
        ...base,
        type: criminal,
        issuedOn: '2026-12-03',
        expiryDate: earlier
      })
    ).toEqual({ ok: true, expiryDate: earlier });
    expect(
      resolveDocumentValidity({
        ...base,
        type: criminal,
        issuedOn: '2026-12-03',
        expiryDate: new Date('2030-01-01T00:00:00.000Z')
      })
    ).toEqual({ ok: true, expiryDate: new Date('2027-12-03T00:00:00.000Z') });
  });
});

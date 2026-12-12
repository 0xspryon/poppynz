import { describe, expect, it } from 'vitest';
import {
  documentExpiredMessage,
  expiryTooLateMessage,
  isCriminalRecordCheck,
  resolveDocumentValidity
} from './kyc-document-validity';

const criminal = {
  credibledCheckTypeValue: 'request_enhanced_criminal_record_check' as const,
  validityMonths: null
};
const international = {
  credibledCheckTypeValue: 'request_international_criminal_record_check' as const,
  validityMonths: null
};
const firstAid = {
  credibledCheckTypeValue: 'request_credential_verification' as const,
  validityMonths: 36
};
const governmentId = { credibledCheckTypeValue: null, validityMonths: null };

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
    expect(
      resolveDocumentValidity({
        ...base,
        type: governmentId,
        issuedOn: '2026-01-01',
        expiryDate: null
      })
    ).toEqual({ ok: true, expiryDate: null });
  });

  it('works out a First Aid expiry from its issue date: 3 years', () => {
    expect(
      resolveDocumentValidity({ ...base, type: firstAid, issuedOn: '2025-02-28', expiryDate: null })
    ).toEqual({ ok: true, expiryDate: new Date('2028-02-28T00:00:00.000Z') });
  });

  it('refuses a typed First Aid expiry later than 3 years after the issue date', () => {
    expect(
      resolveDocumentValidity({
        ...base,
        type: firstAid,
        issuedOn: '2025-02-28',
        expiryDate: new Date('2028-03-01T00:00:00.000Z')
      })
    ).toEqual({ ok: false, message: expiryTooLateMessage(36) });
  });

  it('refuses a typed First Aid expiry more than 3 years from today when no issue date is given', () => {
    const typed = (date: string) =>
      resolveDocumentValidity({
        ...base,
        type: firstAid,
        issuedOn: null,
        expiryDate: new Date(`${date}T00:00:00.000Z`)
      });
    expect(typed('2029-12-04').ok).toBe(true);
    expect(typed('2029-12-05')).toEqual({ ok: false, message: expiryTooLateMessage(36) });
  });

  it('keeps the expiry printed on the card when one is typed', () => {
    const printed = new Date('2027-06-30T00:00:00.000Z');
    expect(
      resolveDocumentValidity({ ...base, type: firstAid, issuedOn: '2025-02-28', expiryDate: printed })
    ).toEqual({ ok: true, expiryDate: printed });
  });

  it('refuses a First Aid certificate whose 3 years are up', () => {
    expect(
      resolveDocumentValidity({ ...base, type: firstAid, issuedOn: '2023-12-04', expiryDate: null })
    ).toMatchObject({ ok: false, message: documentExpiredMessage });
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

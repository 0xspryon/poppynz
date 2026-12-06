import { describe, expect, it } from 'vitest';
import {
  approvalBlockers,
  describeBlocker,
  submissionBlockers,
  waiveSafetyGateWhenAttesting
} from './approval-readiness';

const entry = (
  name: string,
  status: 'missing' | 'submitted' | 'approved' | 'rejected' | 'expired',
  isOptional = false
) => ({ documentTypeId: `${name}-id`, name, isOptional, status });

const vetted = { satisfied: true };
const notVetted = { satisfied: false };

describe('approvalBlockers', () => {
  it('is empty when every required document is approved and the helper has a photo and is vetted', () => {
    expect(
      approvalBlockers({
        role: 'service-provider',
        profile: { image: 'users/p/photo.jpg' },
        vetting: vetted,
        checklist: [entry('ID', 'approved'), entry('VSC', 'missing', true)]
      })
    ).toEqual([]);
  });

  it('blocks on a missing, rejected or unreviewed required document', () => {
    const blockers = approvalBlockers({
      role: 'family',
      profile: { image: null },
      vetting: null,
      checklist: [entry('ID', 'missing'), entry('CRC', 'rejected'), entry('Other', 'submitted')]
    });
    expect(blockers.map((blocker) => blocker.kind)).toEqual([
      'document_missing',
      'document_rejected',
      'document_unreviewed'
    ]);
  });

  it('requires the profile photo for helpers only', () => {
    expect(
      approvalBlockers({
        role: 'service-provider',
        profile: { image: null },
        vetting: vetted,
        checklist: []
      })
    ).toEqual([{ kind: 'photo_missing' }]);
    expect(
      approvalBlockers({ role: 'family', profile: { image: null }, vetting: null, checklist: [] })
    ).toEqual([]);
  });

  it('requires a helper to be vetted, and treats unknown vetting as not vetted', () => {
    const helper = { role: 'service-provider' as const, profile: { image: 'x' }, checklist: [] };
    expect(approvalBlockers({ ...helper, vetting: notVetted })).toEqual([
      { kind: 'vetting_incomplete' }
    ]);
    expect(approvalBlockers({ ...helper, vetting: null })).toEqual([
      { kind: 'vetting_incomplete' }
    ]);
    expect(approvalBlockers({ ...helper, vetting: vetted })).toEqual([]);
  });

  it('never asks a family to be vetted', () => {
    expect(
      approvalBlockers({ role: 'family', profile: { image: null }, vetting: notVetted, checklist: [] })
    ).toEqual([]);
  });

  it('ignores optional documents in any state', () => {
    expect(
      approvalBlockers({
        role: 'family',
        profile: { image: null },
        vetting: null,
        checklist: [entry('VSC', 'rejected', true), entry('First aid', 'submitted', true)]
      })
    ).toEqual([]);
  });
});

describe('submissionBlockers', () => {
  it('lets a request through while documents only await the admin review', () => {
    expect(
      submissionBlockers({
        role: 'service-provider',
        profile: { image: 'x' },
        vetting: vetted,
        checklist: [entry('ID', 'submitted')]
      })
    ).toEqual([]);
  });

  it('lets a helper submit before they are vetted', () => {
    expect(
      submissionBlockers({
        role: 'service-provider',
        profile: { image: 'x' },
        vetting: notVetted,
        checklist: []
      })
    ).toEqual([]);
  });

  it('blocks on what only the applicant can fix', () => {
    expect(
      submissionBlockers({
        role: 'service-provider',
        profile: { image: null },
        vetting: null,
        checklist: [entry('ID', 'missing')]
      }).map((blocker) => blocker.kind)
    ).toEqual(['photo_missing', 'document_missing']);
  });
});

describe('describeBlocker', () => {
  it('names the document', () => {
    expect(
      describeBlocker({ kind: 'document_unreviewed', documentTypeId: 'x', name: 'Government ID' })
    ).toContain('Government ID');
  });

  it('explains the vetting rule', () => {
    expect(describeBlocker({ kind: 'vetting_incomplete' })).toContain('onboarding call');
  });

  it('blocks approval and submission on an expired required document (R9)', () => {
    const input = {
      role: 'family' as const,
      profile: { image: null },
      vetting: null,
      checklist: [entry('First Aid', 'expired')]
    };
    expect(approvalBlockers(input).map((blocker) => blocker.kind)).toEqual(['document_expired']);
    expect(submissionBlockers(input).map((blocker) => blocker.kind)).toEqual(['document_expired']);
    expect(
      describeBlocker({ kind: 'document_expired', documentTypeId: 'x', name: 'First Aid' })
    ).toBe('First Aid has expired and needs a new upload');
  });
});

describe('waiveSafetyGateWhenAttesting', () => {
  const checklist = [
    { documentTypeId: 'gate', isSafetyGate: true },
    { documentTypeId: 'id', isSafetyGate: false }
  ];
  const blockers = [
    { kind: 'document_missing' as const, documentTypeId: 'gate', name: 'Vulnerable Sector Check' },
    { kind: 'document_missing' as const, documentTypeId: 'id', name: 'Government ID' },
    { kind: 'photo_missing' as const }
  ];

  it("drops only the gate's missing entry when the admin is attesting", () => {
    expect(waiveSafetyGateWhenAttesting(blockers, checklist, true)).toEqual(blockers.slice(1));
  });

  it('keeps every blocker when there is nothing to attest', () => {
    expect(waiveSafetyGateWhenAttesting(blockers, checklist, false)).toEqual(blockers);
  });
});

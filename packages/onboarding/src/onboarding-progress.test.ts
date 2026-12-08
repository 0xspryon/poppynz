import { describe, expect, it } from 'bun:test';
import { onboardingProgress } from './onboarding-progress';

type Input = Parameters<typeof onboardingProgress>[0];
type Entry = Input['checklist'][number];

const entry = (overrides: Partial<Entry> = {}): Entry => ({
  documentTypeId: 'id',
  name: 'Government ID',
  isOptional: false,
  isSafetyGate: false,
  status: 'missing',
  ...overrides
});

const profile: Input['profile'] = {
  image: 'photo.jpg',
  firstName: 'Ada',
  lastName: 'L',
  phoneNumber: '1',
  latitude: 43.65,
  longitude: -79.38,
  shortBio: 'Hi'
};

const progress = (overrides: Partial<Input>) =>
  onboardingProgress({
    role: 'service-provider',
    profile,
    checklist: [entry()],
    documentTypeIdsInProgress: new Set(),
    servicesCount: 0,
    ...overrides
  });

describe('onboardingProgress', () => {
  it('walks helpers through profile, documents, services, submit', () => {
    expect(progress({ profile: { ...profile, image: null, shortBio: ' ' } })).toEqual({
      next: { key: 'profile', missingFields: ['photo', 'shortBio'] },
      done: 0,
      total: 4
    });
    expect(progress({})).toMatchObject({ next: { key: 'documents' }, done: 1 });
    const checklist = [entry({ status: 'submitted' })];
    expect(progress({ checklist })).toMatchObject({ next: { key: 'services' }, done: 2 });
    expect(progress({ checklist, servicesCount: 2 })).toMatchObject({
      next: { key: 'submit' },
      done: 3
    });
  });

  it('walks families through location, needs, documents, submit', () => {
    const family = { role: 'family' } as const;
    // A photo and a bio are not asked of families.
    const located = { ...profile, image: null, shortBio: null };
    expect(progress({ ...family, profile: { ...located, latitude: null } }).next.key).toBe(
      'location'
    );
    expect(progress({ ...family, profile: located }).next.key).toBe('needs');
    expect(progress({ ...family, profile: located, servicesCount: 1 }).next.key).toBe('documents');
    expect(
      progress({
        ...family,
        profile: located,
        servicesCount: 1,
        checklist: [entry({ isSafetyGate: true, status: 'submitted' })]
      }).next.key
    ).toBe('submit');
  });

  it('never chases an optional document, or a check already paid for', () => {
    const next = progress({
      checklist: [
        entry({ documentTypeId: 'optional', name: 'First aid', isOptional: true }),
        entry({ documentTypeId: 'paid', name: 'Record check' }),
        entry({ documentTypeId: 'owed', name: 'Work permit' })
      ],
      documentTypeIdsInProgress: new Set(['paid'])
    }).next;
    expect(next).toMatchObject({ key: 'documents', missing: ['Work permit'], total: 2 });
    expect(progress({ checklist: [entry({ isOptional: true })], servicesCount: 1 }).next.key).toBe(
      'submit'
    );
  });

  it('asks again for a rejected or expired document', () => {
    for (const status of ['rejected', 'expired'] as const) {
      expect(progress({ checklist: [entry({ status })], servicesCount: 1 }).next).toMatchObject({
        key: 'documents',
        missing: ['Government ID']
      });
    }
  });
});

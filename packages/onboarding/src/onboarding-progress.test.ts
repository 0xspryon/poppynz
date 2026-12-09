import { describe, expect, it } from 'bun:test';
import {
  documentsStepStatus,
  familyJourney,
  helperJourney,
  hasLocation,
  profileMissingFields,
  type JourneyApproval
} from './onboarding-journey';
import { onboardingProgress } from './onboarding-progress';

type Entry = Parameters<typeof onboardingProgress>[0]['checklist'][number];

const entry = (overrides: Partial<Entry> = {}): Entry => ({
  documentTypeId: 'id',
  name: 'Government ID',
  isOptional: false,
  isSafetyGate: false,
  status: 'missing',
  ...overrides
});

const profile = {
  image: 'photo.jpg' as string | null,
  firstName: 'Ada',
  lastName: 'L',
  phoneNumber: '1',
  latitude: 43.65 as number | null,
  longitude: -79.38,
  shortBio: 'Hi' as string | null
};

type Facts = {
  role: 'family' | 'service-provider';
  profile: typeof profile;
  checklist: ReadonlyArray<Entry>;
  beingChecked: ReadonlySet<string>;
  services: number;
  vetted: boolean;
  payoutsReady: boolean;
  approval: JourneyApproval;
};

/** What the loaders do, from facts instead of the database. */
const progress = (overrides: Partial<Facts> = {}) => {
  const facts: Facts = {
    role: 'service-provider',
    profile,
    checklist: [entry()],
    beingChecked: new Set(),
    services: 0,
    vetted: false,
    payoutsReady: false,
    approval: { approved: false, latestRequestStatus: null },
    ...overrides
  };
  const documents = documentsStepStatus(facts.checklist, facts.beingChecked);
  const missingFields = profileMissingFields(facts.profile);
  const journey =
    facts.role === 'family'
      ? familyJourney({
          locationComplete: hasLocation(facts.profile),
          needsComplete: facts.services > 0,
          documents,
          approval: facts.approval
        })
      : helperJourney({
          profileComplete: missingFields.length === 0,
          servicesComplete: facts.services > 0,
          documents,
          vetted: facts.vetted,
          payoutsReady: facts.payoutsReady,
          approval: facts.approval
        });
  return onboardingProgress({
    role: facts.role,
    journey,
    missingFields,
    checklist: facts.checklist,
    documentTypeIdsInProgress: facts.beingChecked
  });
};

describe('onboardingProgress', () => {
  it("walks helpers through the card's order: profile, services, documents, submit", () => {
    expect(progress({ profile: { ...profile, image: null, shortBio: ' ' } })).toEqual({
      next: { key: 'profile', missingFields: ['photo', 'shortBio'] },
      done: 0,
      total: 7,
      remainingToSubmit: 4,
      readyToSubmit: false
    });
    expect(progress({})).toMatchObject({
      next: { key: 'services' },
      done: 1,
      remainingToSubmit: 3
    });
    expect(progress({ services: 1 })).toMatchObject({
      next: { key: 'documents' },
      done: 2,
      remainingToSubmit: 2
    });
    // An upload the team hasn't reviewed is not done, but it is no longer
    // on the helper: the card shows it in review, and submitting is next.
    const checklist = [entry({ status: 'submitted' })];
    expect(progress({ checklist, services: 1 })).toMatchObject({
      next: { key: 'submit' },
      done: 2,
      remainingToSubmit: 1,
      readyToSubmit: true
    });
  });

  it('counts what the card counts, vetting and payouts included', () => {
    const checklist = [entry({ status: 'approved' })];
    expect(progress({ checklist, services: 1, vetted: true, payoutsReady: true })).toMatchObject({
      next: { key: 'submit' },
      done: 5,
      total: 7
    });
  });

  it('names vetting and payouts after submitting', () => {
    const submitted = {
      checklist: [entry({ status: 'approved' })],
      services: 1,
      approval: { approved: false, latestRequestStatus: 'submitted' }
    } as const;
    expect(progress(submitted)).toMatchObject({
      next: { key: 'vetting' },
      remainingToSubmit: 0,
      readyToSubmit: false
    });
    expect(progress({ ...submitted, vetted: true }).next).toEqual({ key: 'payouts' });
    expect(progress({ ...submitted, vetted: true, payoutsReady: true }).next).toBeNull();
  });

  it('walks families through location, needs, safety check, submit', () => {
    const family = { role: 'family' } as const;
    // A photo and a bio are not asked of families.
    const located = { ...profile, image: null, shortBio: null };
    const safetyCheck = [entry({ isSafetyGate: true, name: 'Vulnerable Sector Check' })];
    expect(progress({ ...family, profile: { ...located, latitude: null } })).toMatchObject({
      next: { key: 'location' },
      done: 0,
      total: 5
    });
    expect(progress({ ...family, profile: located }).next).toEqual({ key: 'needs' });
    expect(
      progress({ ...family, profile: located, services: 1, checklist: safetyCheck }).next
    ).toMatchObject({ key: 'documents', safetyCheckOnly: true });
    expect(
      progress({
        ...family,
        profile: located,
        services: 1,
        checklist: [entry({ isSafetyGate: true, status: 'submitted' })]
      }).next
    ).toEqual({ key: 'submit' });
  });

  it('never chases an optional document, or a check already paid for', () => {
    const next = progress({
      services: 1,
      checklist: [
        entry({ documentTypeId: 'optional', name: 'First aid', isOptional: true }),
        entry({ documentTypeId: 'paid', name: 'Record check' }),
        entry({ documentTypeId: 'owed', name: 'Work permit' })
      ],
      beingChecked: new Set(['paid'])
    }).next;
    expect(next).toMatchObject({ key: 'documents', missing: ['Work permit'], total: 2 });
    expect(progress({ checklist: [entry({ isOptional: true })], services: 1 }).next).toEqual({
      key: 'submit'
    });
  });

  it('asks again for a rejected or expired document', () => {
    for (const status of ['rejected', 'expired'] as const) {
      expect(progress({ checklist: [entry({ status })], services: 1 }).next).toMatchObject({
        key: 'documents',
        missing: ['Government ID']
      });
    }
  });
});

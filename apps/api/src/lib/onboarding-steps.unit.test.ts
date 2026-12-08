import { describe, expect, it } from 'vitest';
import {
  documentsStepStatus,
  familyJourney,
  helperJourney,
  type JourneyApproval
} from './onboarding-steps';

const none: JourneyApproval = { approved: false, latestRequestStatus: null };

describe('documentsStepStatus', () => {
  it('is done with nothing required', () => {
    expect(documentsStepStatus([])).toBe('done');
  });

  it('is todo while a required document is missing, expired or rejected', () => {
    for (const status of ['missing', 'expired', 'rejected'] as const) {
      expect(
        documentsStepStatus([
          { documentTypeId: 'a', isOptional: false, status: 'approved' },
          { documentTypeId: 'b', isOptional: false, status }
        ])
      ).toBe('todo');
    }
  });

  it('is in review once everything required is in but not all approved', () => {
    expect(
      documentsStepStatus([
        { documentTypeId: 'a', isOptional: false, status: 'approved' },
        { documentTypeId: 'b', isOptional: false, status: 'submitted' }
      ])
    ).toBe('in_review');
  });

  it('treats a missing document a paid check will produce as in review', () => {
    const checklist = [{ documentTypeId: 'gate', isOptional: false, status: 'missing' as const }];
    expect(documentsStepStatus(checklist, new Set(['gate']))).toBe('in_review');
    expect(documentsStepStatus(checklist, new Set(['other']))).toBe('todo');
  });

  it('is done when every required document is approved, ignoring optional ones', () => {
    expect(
      documentsStepStatus([
        { documentTypeId: 'a', isOptional: false, status: 'approved' },
        { documentTypeId: 'c', isOptional: true, status: 'missing' }
      ])
    ).toBe('done');
  });
});

describe('familyJourney', () => {
  const ready = {
    locationComplete: true,
    needsComplete: true,
    documents: 'in_review' as const
  };

  it('starts at the profile step with submit and approval locked', () => {
    const journey = familyJourney({
      locationComplete: false,
      needsComplete: false,
      documents: 'todo',
      approval: none
    });
    expect(journey.steps.map((step) => [step.key, step.status])).toEqual([
      ['profile', 'todo'],
      ['needs', 'todo'],
      ['safety_verification', 'todo'],
      ['submit', 'locked'],
      ['approval', 'locked']
    ]);
    expect(journey.nextStep).toBe('profile');
    expect(journey).toMatchObject({ completed: 0, total: 5, complete: false });
  });

  it('unlocks submitting once the earlier steps are done or in review', () => {
    const journey = familyJourney({ ...ready, approval: none });
    expect(journey.steps.find((step) => step.key === 'submit')?.status).toBe('todo');
    expect(journey.nextStep).toBe('submit');
  });

  it('waits on review after submitting, with no next step', () => {
    const journey = familyJourney({
      ...ready,
      approval: { approved: false, latestRequestStatus: 'submitted' }
    });
    expect(journey.steps.find((step) => step.key === 'submit')?.status).toBe('done');
    expect(journey.steps.find((step) => step.key === 'approval')?.status).toBe('in_review');
    expect(journey.nextStep).toBeNull();
    expect(journey.complete).toBe(false);
  });

  it('asks to resubmit after a rejection', () => {
    const journey = familyJourney({
      ...ready,
      approval: { approved: false, latestRequestStatus: 'rejected' }
    });
    expect(journey.nextStep).toBe('submit');
    expect(journey.steps.find((step) => step.key === 'approval')?.status).toBe('locked');
  });

  it('asks to resubmit when an approval lapsed or was revoked', () => {
    const journey = familyJourney({
      ...ready,
      approval: { approved: false, latestRequestStatus: 'approved' }
    });
    expect(journey.nextStep).toBe('submit');
  });

  it('is complete when every step is done', () => {
    const journey = familyJourney({
      ...ready,
      documents: 'done',
      approval: { approved: true, latestRequestStatus: 'approved' }
    });
    expect(journey).toMatchObject({ completed: 5, total: 5, complete: true, nextStep: null });
  });

  it('keeps the next step on an undone step even after approval', () => {
    // An approved family whose check has since expired owes a fresh one.
    const journey = familyJourney({
      ...ready,
      documents: 'todo',
      approval: { approved: true, latestRequestStatus: 'approved' }
    });
    expect(journey.complete).toBe(false);
    expect(journey.nextStep).toBe('safety_verification');
  });
});

describe('helperJourney', () => {
  const ready = {
    profileComplete: true,
    servicesComplete: true,
    documents: 'in_review' as const,
    vetted: false,
    payoutsReady: false
  };

  it('lists the helper steps in order', () => {
    const journey = helperJourney({
      profileComplete: false,
      servicesComplete: false,
      documents: 'todo',
      vetted: false,
      payoutsReady: false,
      approval: none
    });
    expect(journey.steps.map((step) => [step.key, step.status])).toEqual([
      ['profile', 'todo'],
      ['services', 'todo'],
      ['documents', 'todo'],
      ['submit', 'locked'],
      ['vetting', 'todo'],
      ['approval', 'locked'],
      ['payouts', 'todo']
    ]);
    expect(journey).toMatchObject({ nextStep: 'profile', completed: 0, total: 7 });
  });

  it('asks a helper to submit before vetting is done (the admin call can follow)', () => {
    const journey = helperJourney({ ...ready, approval: none });
    expect(journey.steps.find((step) => step.key === 'submit')?.status).toBe('todo');
    expect(journey.nextStep).toBe('submit');
  });

  it('moves on to payouts while the application is under review', () => {
    const journey = helperJourney({
      ...ready,
      vetted: true,
      approval: { approved: false, latestRequestStatus: 'submitted' }
    });
    expect(journey.nextStep).toBe('payouts');
  });

  it('is complete only once payouts are set up too', () => {
    const approved = { approved: true, latestRequestStatus: 'approved' as const };
    const base = { ...ready, documents: 'done' as const, vetted: true, approval: approved };
    expect(helperJourney(base).complete).toBe(false);
    expect(helperJourney({ ...base, payoutsReady: true })).toMatchObject({
      complete: true,
      completed: 7,
      total: 7,
      nextStep: null
    });
  });
});

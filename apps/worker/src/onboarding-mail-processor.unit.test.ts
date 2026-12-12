import {
  DBNotFoundError,
  EmptyVouchRepoTest,
  makeApplicantInterviewRepoTest,
  makeApprovalRepoTest,
  makeApprovalRequestRepoTest,
  makeCheckOrderRepoTest,
  makeKycDocumentRepoTest,
  makeKycDocumentTypeRepoTest,
  makeOnboardingMailRepoTest,
  makePayoutAccountRepoTest,
  makeSafetyVerificationRepoTest,
  makeServiceNeededRepoTest,
  makeServiceOfferedRepoTest,
  makeUserProfileRepoTest,
  type DocumentAcceptance,
  type OnboardingReminderCandidate
} from '@repo/db';
import {
  MailerError,
  makeMailerTest,
  type DocumentsAcceptedMail,
  type OnboardingReminderMail
} from '@repo/mail';
import { makePaymentsTest } from '@repo/payments';
import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import {
  dueReminder,
  isSendHour,
  processDocumentAcceptances,
  processOnboardingReminders
} from './onboarding-mail-processor';

const hour = 60 * 60 * 1000;
const day = 24 * hour;
/** 10:15 in Toronto (EST). */
const now = new Date('2026-12-08T15:15:00.000Z');
const uiOrigin = 'https://app.poppynz.com';
const ago = (ms: number) => new Date(now.getTime() - ms);

const toronto = { latitude: 43.65, longitude: -79.38 };
const vancouver = { latitude: 49.28, longitude: -123.12 };
const stJohns = { latitude: 47.56, longitude: -52.71 };

const candidate = (
  overrides: Partial<OnboardingReminderCandidate> = {}
): OnboardingReminderCandidate => ({
  userId: 'user-1',
  email: 'helper@example.com',
  name: 'Helper One',
  role: 'service-provider',
  signedUpAt: ago(1.5 * day),
  lastActiveAt: ago(1.2 * day),
  remindersSent: 0,
  lastReminderAt: null,
  readySentAt: null,
  unsubscribeToken: '7b7f4a36-7f3f-4e0c-9f0f-0d6a3f1f9f10',
  firstName: 'Ada',
  language: 'en',
  ...toronto,
  ...overrides
});

describe('isSendHour', () => {
  it('is 10:00 to 10:59 where the applicant lives', () => {
    expect(isSendHour(toronto, now)).toBe(true);
    expect(isSendHour(vancouver, now)).toBe(false);
    expect(isSendHour(vancouver, new Date('2026-07-08T17:00:00.000Z'))).toBe(true);
    expect(isSendHour(toronto, new Date('2026-12-08T16:00:00.000Z'))).toBe(false);
    // UTC-3:30.
    expect(isSendHour(stJohns, new Date('2026-12-08T13:30:00.000Z'))).toBe(true);
    expect(isSendHour(stJohns, new Date('2026-12-08T13:15:00.000Z'))).toBe(false);
  });

  it('uses Toronto when the location is unknown', () => {
    expect(isSendHour({ latitude: null, longitude: null }, now)).toBe(true);
  });
});

describe('dueReminder', () => {
  it('sends the first after 24 hours without activity', () => {
    expect(dueReminder(candidate(), false, now)).toBe('first');
    expect(dueReminder(candidate({ lastActiveAt: ago(day - 1) }), false, now)).toBeNull();
  });

  it('sends the second from day 3 and the last from day 7', () => {
    const second = candidate({ remindersSent: 1, lastReminderAt: ago(2 * day) });
    expect(dueReminder({ ...second, signedUpAt: ago(3 * day - 1) }, false, now)).toBeNull();
    expect(dueReminder({ ...second, signedUpAt: ago(3 * day) }, false, now)).toBe('second');
    const last = candidate({ remindersSent: 2, lastReminderAt: ago(4 * day) });
    expect(dueReminder({ ...last, signedUpAt: ago(7 * day - 1) }, false, now)).toBeNull();
    expect(dueReminder({ ...last, signedUpAt: ago(7 * day) }, false, now)).toBe('last');
  });

  it('spaces them out for somebody who comes back long after signing up', () => {
    const late = candidate({ signedUpAt: ago(60 * day), remindersSent: 1 });
    expect(dueReminder({ ...late, lastReminderAt: ago(day) }, false, now)).toBeNull();
    // 10:55 to 10:05 two days later is still two days.
    expect(dueReminder({ ...late, lastReminderAt: ago(2 * day - hour) }, false, now)).toBe(
      'second'
    );
  });

  it('never sends a fourth', () => {
    const done = candidate({
      remindersSent: 3,
      signedUpAt: ago(60 * day),
      lastReminderAt: ago(30 * day)
    });
    expect(dueReminder(done, false, now)).toBeNull();
    expect(dueReminder(done, true, now)).toBeNull();
  });

  it('tells a ready helper once, in place of the next reminder', () => {
    const ready = candidate({
      signedUpAt: ago(2.5 * day),
      remindersSent: 1,
      lastReminderAt: ago(1 * day)
    });
    expect(dueReminder(ready, true, now)).toBe('ready');
    expect(dueReminder({ ...ready, readySentAt: ago(1 * day) }, true, now)).toBeNull();
    expect(dueReminder({ ...ready, lastReminderAt: ago(2 * hour) }, true, now)).toBeNull();
    // Families have no such mail; they follow the normal days.
    expect(dueReminder({ ...ready, role: 'family' }, true, now)).toBeNull();
  });
});

const documentType = {
  id: 'type-1',
  name: 'Government ID',
  appliesToRole: 'service-provider',
  isOptional: false,
  isSafetyGate: false,
  requiresExpiryDate: false,
  credibledCheckTypeValue: null,
  countryCode: null,
  provinceCode: null
};
const optionalType = { ...documentType, id: 'type-2', name: 'First aid', isOptional: true };

type State = {
  documentStatus?: 'submitted' | 'approved';
  services?: number;
  submitted?: boolean;
  approved?: boolean;
  /** An admin met them on a call, which vets a helper. */
  vetted?: boolean;
  payoutsReady?: boolean;
  mailFails?: boolean;
  claimLost?: boolean;
  progressFailsFor?: string;
};

const run = async <A>(
  program: Effect.Effect<A, unknown, any>,
  input: State & {
    candidates?: Array<OnboardingReminderCandidate>;
    acceptances?: Array<DocumentAcceptance>;
  }
) => {
  const recorded = {
    reminders: [] as Array<OnboardingReminderMail>,
    accepted: [] as Array<DocumentsAcceptedMail>,
    claims: [] as Array<{ userId: string; ready: boolean; inactiveSince: Date }>,
    released: [] as Array<string>
  };
  const notFound = Effect.fail(new DBNotFoundError({ entity: 'x', value: '' } as never));
  const fails = Effect.fail(new MailerError({ cause: 'down' } as never));
  const unused = {} as Record<string, never>;
  // A small stand-in for the table, so a rerun sees what the first run did.
  const sent = new Map((input.candidates ?? []).map((c) => [c.userId, c.remindersSent]));
  const layer = Layer.mergeAll(
    makeOnboardingMailRepoTest({
      listReminderCandidates: () => Effect.succeed(input.candidates ?? []),
      claimReminder: (item, { ready, inactiveSince }) =>
        Effect.sync(() => {
          recorded.claims.push({ userId: item.userId, ready, inactiveSince });
          if (input.claimLost || sent.get(item.userId) !== item.remindersSent) return false;
          sent.set(item.userId, item.remindersSent + 1);
          return true;
        }),
      releaseReminder: (item) =>
        Effect.sync(() => {
          recorded.released.push(item.userId);
          sent.set(item.userId, item.remindersSent);
        }),
      listUnannouncedAcceptances: () => Effect.succeed(input.acceptances ?? []),
      claimAcceptances: (items) => Effect.succeed(input.claimLost ? [] : [...items]),
      releaseAcceptances: (items) =>
        Effect.sync(() => void recorded.released.push(...items.map((item) => item.id)))
    }),
    makeMailerTest({
      sendOnboardingReminder: (mail) =>
        input.mailFails ? fails : Effect.sync(() => void recorded.reminders.push(mail)),
      sendDocumentsAccepted: (mail) =>
        input.mailFails ? fails : Effect.sync(() => void recorded.accepted.push(mail))
    }),
    makeUserProfileRepoTest({
      ...unused,
      findByUserId: (userId: string) =>
        userId === input.progressFailsFor
          ? notFound
          : Effect.succeed({
              userId,
              language: 'fr',
              image: 'photo.jpg',
              firstName: 'Ada',
              lastName: 'L',
              phoneNumber: '1',
              shortBio: 'Hi',
              country: 'Canada',
              stateProvince: 'ON',
              livedAbroadCountries: null,
              ...toronto
            })
    } as never),
    makeKycDocumentTypeRepoTest({
      ...unused,
      listActive: () => Effect.succeed([documentType, optionalType])
    } as never),
    makeKycDocumentRepoTest({
      ...unused,
      findByUserId: () =>
        Effect.succeed(
          input.documentStatus
            ? [
                {
                  id: 'doc-1',
                  documentTypeId: 'type-1',
                  status: input.documentStatus,
                  expiryDate: null,
                  createdAt: now
                }
              ]
            : []
        )
    } as never),
    makeServiceOfferedRepoTest({
      ...unused,
      listByUserId: () => Effect.succeed(Array.from({ length: input.services ?? 0 }, () => ({})))
    } as never),
    makeServiceNeededRepoTest({ ...unused, listByUserId: () => Effect.succeed([]) } as never),
    makeSafetyVerificationRepoTest({
      ...unused,
      findLive: () => Effect.succeed(null),
      listByUser: () => Effect.succeed([])
    } as never),
    makeCheckOrderRepoTest({ ...unused, findOpen: () => Effect.succeed(null) } as never),
    makeApprovalRepoTest({
      ...unused,
      findCurrentByUserId: () => (input.approved ? Effect.succeed({}) : notFound)
    } as never),
    makeApprovalRequestRepoTest({
      ...unused,
      findLatestByUserId: () =>
        input.submitted ? Effect.succeed({ status: 'submitted' }) : notFound
    } as never),
    EmptyVouchRepoTest,
    makeApplicantInterviewRepoTest({
      ...unused,
      listLiveForApplicants: (userIds: ReadonlyArray<string>) =>
        Effect.succeed(
          input.vetted
            ? userIds.map((applicantUserId) => ({ applicantUserId, createdAt: now }) as never)
            : []
        )
    } as never),
    makePaymentsTest({ provider: 'stripe' }),
    makePayoutAccountRepoTest({
      findByUserId: () =>
        Effect.succeed(
          input.payoutsReady ? ({ status: 'ready', provider: 'stripe' } as never) : null
        )
    })
  );
  const result = await Effect.runPromise(
    program.pipe(Effect.provide(layer)) as Effect.Effect<A, unknown>
  );
  return { result, recorded };
};

describe('processOnboardingReminders', () => {
  it('reminds about the step that is next for that person', async () => {
    const { result, recorded } = await run(processOnboardingReminders(now, uiOrigin), {
      candidates: [candidate()]
    });
    expect(result).toEqual({ candidates: 1, sent: 1, skipped: 0, failed: 0 });
    expect(recorded.reminders).toHaveLength(1);
    expect(recorded.reminders[0]).toMatchObject({
      email: 'helper@example.com',
      kind: 'first',
      name: 'Ada',
      // The getting-started card's order and counts: services come before
      // documents, and vetting, approval and payouts count too.
      step: { key: 'services' },
      done: 1,
      total: 7,
      // Services, documents, submit.
      remaining: 3,
      unsubscribeLink: `${uiOrigin}/unsubscribe/7b7f4a36-7f3f-4e0c-9f0f-0d6a3f1f9f10`,
      idempotencyKey: 'onboarding-reminder-user-1-1'
    });
    expect(recorded.claims[0]!.inactiveSince).toEqual(ago(day));
  });

  it('asks for documents once services are set, never the optional ones', async () => {
    const { recorded } = await run(processOnboardingReminders(now, uiOrigin), {
      candidates: [candidate()],
      services: 1
    });
    expect(recorded.reminders[0]).toMatchObject({
      step: { key: 'documents', missing: ['Government ID'], submitted: 0, total: 1 },
      done: 2,
      remaining: 2
    });
  });

  it('tells a helper who only has to submit that they are ready', async () => {
    const { recorded } = await run(processOnboardingReminders(now, uiOrigin), {
      candidates: [candidate()],
      documentStatus: 'submitted',
      services: 1
    });
    expect(recorded.reminders[0]).toMatchObject({ kind: 'ready', step: { key: 'submit' } });
    expect(recorded.claims[0]!.ready).toBe(true);
  });

  it('sends nothing twice when the job runs again on the same list', async () => {
    const { result, recorded } = await run(
      Effect.all([
        processOnboardingReminders(now, uiOrigin),
        processOnboardingReminders(now, uiOrigin)
      ]),
      { candidates: [candidate()] }
    );
    expect(recorded.reminders).toHaveLength(1);
    expect(result[1]).toMatchObject({ sent: 0, skipped: 1 });
  });

  it('sends nothing when they submitted or unsubscribed since the list was read', async () => {
    const { recorded } = await run(processOnboardingReminders(now, uiOrigin), {
      candidates: [candidate()],
      claimLost: true
    });
    expect(recorded.reminders).toEqual([]);
  });

  it('gives the reminder back when the mail fails', async () => {
    const { result, recorded } = await run(processOnboardingReminders(now, uiOrigin), {
      candidates: [candidate()],
      mailFails: true
    });
    expect(result).toMatchObject({ sent: 0, failed: 1 });
    expect(recorded.released).toEqual(['user-1']);
  });

  it('still reminds the others when one person fails', async () => {
    const { result, recorded } = await run(processOnboardingReminders(now, uiOrigin), {
      candidates: [candidate({ userId: 'broken' }), candidate({ userId: 'user-2' })],
      progressFailsFor: 'broken'
    });
    expect(result).toMatchObject({ sent: 1, failed: 1 });
    expect(recorded.reminders[0]!.idempotencyKey).toBe('onboarding-reminder-user-2-1');
  });

  it('claims nothing outside the sending hour', async () => {
    const { recorded } = await run(processOnboardingReminders(now, uiOrigin), {
      candidates: [candidate(vancouver)]
    });
    expect(recorded.claims).toEqual([]);
  });
});

const acceptance = (overrides: Partial<DocumentAcceptance> = {}): DocumentAcceptance => ({
  source: 'kyc',
  id: 'doc-1',
  userId: 'user-1',
  email: 'helper@example.com',
  name: 'Helper One',
  role: 'service-provider',
  documentName: 'Government ID',
  acceptedAt: ago(hour),
  ...overrides
});

describe('processDocumentAcceptances', () => {
  const tick = processDocumentAcceptances(now, uiOrigin);

  it('waits an hour after the first, then sends one mail for all of them', async () => {
    const early = await run(tick, { acceptances: [acceptance({ acceptedAt: ago(hour - 1) })] });
    expect(early.recorded.accepted).toEqual([]);

    const { recorded } = await run(tick, {
      acceptances: [
        acceptance(),
        acceptance({ id: 'doc-2', documentName: 'Work permit', acceptedAt: ago(60_000) }),
        acceptance({ id: 'doc-3', userId: 'user-2', email: 'other@example.com' })
      ]
    });
    expect(recorded.accepted.map((mail) => [mail.email, mail.documentNames])).toEqual([
      ['helper@example.com', ['Government ID', 'Work permit']],
      ['other@example.com', ['Government ID']]
    ]);
    expect(recorded.accepted[0]!.locale).toBe('fr');
  });

  const settled = { vetted: true, payoutsReady: true } as const;
  it.each([
    ['the next step before submitting', { documentStatus: 'approved' }, 'services'],
    [
      'vetting, after submitting',
      { documentStatus: 'approved', services: 1, submitted: true },
      'vetting'
    ],
    [
      'payouts, once approved',
      { documentStatus: 'approved', services: 1, approved: true, vetted: true },
      'payouts'
    ]
  ] as const)('names the next step: %s', async (_, state, key) => {
    const { recorded } = await run(tick, { acceptances: [acceptance()], ...state });
    expect(recorded.accepted[0]!.after).toEqual({ kind: 'next', step: { key } });
  });

  it.each([
    [
      'approved profiles',
      { documentStatus: 'approved', services: 1, approved: true, ...settled },
      'approved'
    ],
    [
      'the last document of a submitted profile',
      { documentStatus: 'approved', services: 1, submitted: true, ...settled },
      'final_review'
    ],
    [
      'others still in review',
      { documentStatus: 'submitted', services: 1, submitted: true, ...settled },
      'in_review'
    ]
  ] as const)('says where it stands when nothing is on them: %s', async (_, state, kind) => {
    const { recorded } = await run(tick, { acceptances: [acceptance()], ...state });
    expect(recorded.accepted[0]!.after.kind).toBe(kind);
  });

  it('gives them back when the mail fails, and skips ones already taken', async () => {
    const failed = await run(tick, { acceptances: [acceptance()], mailFails: true });
    expect(failed.recorded.released).toEqual(['doc-1']);
    const taken = await run(tick, { acceptances: [acceptance()], claimLost: true });
    expect(taken.recorded.accepted).toEqual([]);
  });
});

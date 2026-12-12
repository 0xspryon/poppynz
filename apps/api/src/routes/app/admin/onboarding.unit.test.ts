import { SqlError } from '@effect/sql/SqlError';
import {
  DBNotFoundError,
  EmptyApplicantInterviewRepoTest,
  EmptyApprovalRepoTest,
  EmptyApprovalRequestRepoTest,
  EmptyCheckOrderRepoTest,
  EmptyKycDocumentRepoTest,
  EmptySafetyVerificationRepoTest,
  EmptyServiceNeededRepoTest,
  EmptyServiceOfferedRepoTest,
  EmptyVouchRepoTest,
  makeAdminOnboardingRepoTest,
  makeKycDocumentTypeRepoTest,
  makeUserProfileRepoTest,
  type OnboardingApplicantRow,
  type OnboardingReminderTarget
} from '@repo/db';
import { Effect, Exit, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { MailerError, makeMailerTest, type OnboardingReminderMail } from '@/api/lib/mailer';
import {
  applicantProgram,
  leadTimes,
  listOnboardingProgram,
  listOutreachProgram,
  logContactProgram,
  sendReminderProgram,
  stagesOf,
  type ApplicantStage
} from './onboarding.handler';

const day = (n: number) => new Date(Date.UTC(2026, 11, n, 12));

const row = (overrides: Partial<OnboardingApplicantRow>): OnboardingApplicantRow => ({
  userId: 'u1',
  name: 'Account name',
  email: 'u1@x.test',
  role: 'family',
  firstName: null,
  lastName: null,
  phoneNumber: null,
  banned: false,
  signedUpAt: day(1),
  lastActiveAt: null,
  submittedAt: null,
  approvedAt: null,
  revokedAt: null,
  firstCareAt: null,
  remindersSent: 0,
  lastReminderAt: null,
  unsubscribedAt: null,
  bouncedAt: null,
  outreachCount: 0,
  lastOutreachAt: null,
  ...overrides
});

const target = (overrides: Partial<OnboardingReminderTarget> = {}): OnboardingReminderTarget => ({
  userId: 'u1',
  email: 'u1@x.test',
  name: 'Account name',
  firstName: 'Ana',
  role: 'family',
  language: 'fr',
  unsubscribeToken: 'token-1',
  unsubscribedAt: null,
  bouncedAt: null,
  ...overrides
});

const entry = {
  id: 'outreach-1',
  kind: 'reminder_email' as const,
  method: 'email' as const,
  note: null,
  adminName: 'Kay',
  createdAt: day(10)
};

const progress = {
  next: { key: 'needs' as const },
  done: 1,
  total: 5,
  remainingToSubmit: 2,
  readyToSubmit: false,
  approved: false
};

const run = <A, E>(effect: Effect.Effect<A, E, never>) => Effect.runPromiseExit(effect);
const failureTag = (exit: Exit.Exit<unknown, { _tag: string }>) =>
  Exit.isFailure(exit) && exit.cause._tag === 'Fail' ? exit.cause.error._tag : null;

describe('leadTimes', () => {
  const rows = [
    // 2 days to submit, 3 more to approval, 5 more to first care.
    row({ userId: 'a', submittedAt: day(3), approvedAt: day(6), firstCareAt: day(11) }),
    // 4 days to submit, 1 more to approval.
    row({ userId: 'b', submittedAt: day(5), approvedAt: day(6) }),
    // Still on their way: counts as signed up only.
    row({ userId: 'c' }),
    // Banned and helpers are left out of the family numbers.
    row({ userId: 'd', banned: true, submittedAt: day(2), approvedAt: day(2) }),
    row({ userId: 'e', role: 'service-provider', submittedAt: day(30), approvedAt: day(30) })
  ];

  it('gives the median days for each leg, from people who reached both ends', () => {
    const report = leadTimes(rows, 'family', null);
    expect(report.reached).toEqual({ signedUp: 3, submitted: 2, approved: 2, firstCare: 1 });
    expect(report.legs).toEqual([
      { key: 'signedUpToSubmitted', medianDays: 3, count: 2 },
      { key: 'submittedToApproved', medianDays: 2, count: 2 },
      { key: 'signedUpToApproved', medianDays: 5, count: 2 },
      { key: 'approvedToFirstCare', medianDays: 5, count: 1 }
    ]);
  });

  it('only counts people who signed up in the window', () => {
    const report = leadTimes([...rows, row({ userId: 'late', signedUpAt: day(20) })], 'family', day(15));
    expect(report.reached.signedUp).toBe(1);
    expect(report.legs.every((leg) => leg.medianDays === null && leg.count === 0)).toBe(true);
  });
});

describe('listOnboardingProgram', () => {
  it('lists each person with their stage, dates, reminders and outreach', async () => {
    const stage: ApplicantStage = {
      steps: [{ key: 'profile', status: 'done' }, { key: 'needs', status: 'todo' }],
      nextStep: 'needs',
      completed: 1,
      total: 2,
      complete: false
    };
    const exit = await run(
      listOnboardingProgram(day(12), (applicants) =>
        Effect.succeed(applicants.map((applicant) => (applicant.userId === 'u1' ? stage : null)))
      ).pipe(
        Effect.provide(
          makeAdminOnboardingRepoTest({
            listApplicants: () =>
              Effect.succeed([
                row({ firstName: 'Ana', lastName: 'B', submittedAt: day(3), remindersSent: 2, unsubscribedAt: day(4) }),
                // Approved on day 5, revoked on day 8: the first approval stays.
                row({ userId: 'u3', approvedAt: day(5), revokedAt: day(8) }),
                row({ userId: 'u2', role: 'service-provider', name: '', email: 'h@x.test', outreachCount: 1, lastOutreachAt: day(9) })
              ])
          })
        )
      )
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    if (!Exit.isSuccess(exit)) return;
    const [ana, revoked, helper] = exit.value.applicants;
    expect(revoked?.dates).toMatchObject({
      approved: day(5).toISOString(),
      revoked: day(8).toISOString()
    });
    expect(ana).toMatchObject({
      name: 'Ana B',
      stage,
      dates: {
        signedUp: day(1).toISOString(),
        submitted: day(3).toISOString(),
        approved: null,
        revoked: null
      },
      reminders: { sent: 2, unsubscribed: true, bounced: false }
    });
    // No profile name or account name: the email stands in.
    expect(helper).toMatchObject({ name: 'h@x.test', stage: null, outreach: { count: 1, last: day(9).toISOString() } });
    expect(exit.value.leadTimes.family.allTime.reached.submitted).toBe(1);
  });

  it('reports a database failure as unavailable', async () => {
    const exit = await run(
      listOnboardingProgram(day(12), () => Effect.succeed([])).pipe(
        Effect.provide(makeAdminOnboardingRepoTest({ listApplicants: () => Effect.fail(new Error('down') as never) }))
      )
    );
    expect(failureTag(exit)).toBe('AdminOnboardingRepoError');
  });
});

describe('stagesOf', () => {
  it('reads the document types once for everyone, and each profile once', async () => {
    let typeReads = 0;
    const profileReads: Array<string> = [];
    const notUsed = () => Effect.fail(new DBNotFoundError({ entity: 'x', value: '' }));
    const layer = Layer.mergeAll(
      makeKycDocumentTypeRepoTest({
        listActive: () => {
          typeReads += 1;
          return Effect.succeed([]);
        },
        findActiveById: notUsed,
        create: () => notUsed() as never,
        update: notUsed,
        softDelete: notUsed
      }),
      makeUserProfileRepoTest({
        create: () => Effect.die('not used'),
        findByUserId: (userId) => {
          profileReads.push(userId);
          // u3 has no profile yet: listed with no stage.
          return userId === 'u3'
            ? Effect.fail(new DBNotFoundError({ entity: 'userProfile', value: userId }))
            : Effect.succeed({ userId, latitude: 45.5, longitude: -73.6 } as never);
        },
        updateByUserId: () => Effect.die('not used'),
        updateLocationByUserId: () => Effect.die('not used')
      }),
      EmptyApprovalRepoTest,
      EmptyApprovalRequestRepoTest,
      EmptyKycDocumentRepoTest,
      EmptyServiceOfferedRepoTest,
      EmptyServiceNeededRepoTest,
      EmptySafetyVerificationRepoTest,
      EmptyCheckOrderRepoTest,
      EmptyVouchRepoTest,
      EmptyApplicantInterviewRepoTest
    );
    const stages = await Effect.runPromise(
      stagesOf([row({}), row({ userId: 'u2' }), row({ userId: 'u3' })]).pipe(
        Effect.provide(layer as never)
      ) as Effect.Effect<ReadonlyArray<ApplicantStage>>
    );
    expect(stages.map((stage) => stage?.nextStep ?? null)).toEqual(['needs', 'needs', null]);
    expect(stages[2]).toBeNull();
    expect(typeReads).toBe(1);
    expect(profileReads.sort()).toEqual(['u1', 'u2', 'u3']);
  });
});

describe('sendReminderProgram', () => {
  const setup = (input: {
    target?: OnboardingReminderTarget | null;
    progress?: typeof progress | 'no_profile';
    send?: (mail: OnboardingReminderMail) => Effect.Effect<void, MailerError>;
  }) => {
    const sent: Array<OnboardingReminderMail> = [];
    const recorded: Array<unknown> = [];
    const tokensMade: Array<string> = [];
    const layer = Layer.mergeAll(
      makeAdminOnboardingRepoTest({
        findReminderTarget: () => Effect.succeed(input.target === undefined ? target() : input.target),
        ensureUnsubscribeToken: (userId) => {
          tokensMade.push(userId);
          return Effect.succeed('token-new');
        },
        recordOutreach: (outreach) => {
          recorded.push(outreach);
          return Effect.succeed(entry);
        }
      }),
      makeMailerTest({
        sendOnboardingReminder: (mail) => {
          sent.push(mail);
          return input.send ? input.send(mail) : Effect.void;
        }
      })
    );
    const program = sendReminderProgram({
      adminUserId: 'admin-1',
      userId: 'u1',
      uiOrigin: 'https://app.poppynz.com',
      loadProgress: () =>
        input.progress === 'no_profile'
          ? Effect.fail({ _tag: 'DBNotFoundError' as const })
          : Effect.succeed(input.progress ?? progress)
    }).pipe(Effect.provide(layer));
    return { program, sent, recorded, tokensMade };
  };

  it('sends the mail about their next step, in their language, and records it', async () => {
    const { program, sent, recorded } = setup({});
    const exit = await run(program);
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(recorded).toEqual([
      { userId: 'u1', adminUserId: 'admin-1', kind: 'reminder_email', method: 'email', note: null }
    ]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      email: 'u1@x.test',
      kind: 'first',
      name: 'Ana',
      role: 'family',
      step: { key: 'needs' },
      locale: 'fr',
      unsubscribeLink: 'https://app.poppynz.com/unsubscribe/token-1',
      idempotencyKey: expect.stringMatching(/^onboarding-admin-reminder-/)
    });
  });

  it('gives someone with no reminder row an unsubscribe link without enrolling them', async () => {
    // The repo makes that row with the automatic reminders off.
    const { program, sent, tokensMade } = setup({ target: target({ unsubscribeToken: null }) });
    expect(Exit.isSuccess(await run(program))).toBe(true);
    expect(tokensMade).toEqual(['u1']);
    expect(sent[0]?.unsubscribeLink).toBe('https://app.poppynz.com/unsubscribe/token-new');
  });

  it('makes no reminder row for someone who already has one', async () => {
    const { program, tokensMade } = setup({});
    await run(program);
    expect(tokensMade).toEqual([]);
  });

  it('sends the "ready to submit" mail when submitting is all that is left', async () => {
    const { program, sent } = setup({ progress: { ...progress, next: { key: 'submit' } as never, readyToSubmit: true } });
    await run(program);
    expect(sent[0]?.kind).toBe('ready');
  });

  it.each([
    ['an unknown person', { target: null }, 'OnboardingApplicantNotFoundError'],
    ['someone who unsubscribed', { target: target({ unsubscribedAt: day(2) }) }, 'OnboardingUnsubscribedError'],
    ['an address that bounced', { target: target({ bouncedAt: day(2) }) }, 'OnboardingBouncedError'],
    ['someone waiting on our team', { progress: { ...progress, next: null } as never }, 'OnboardingNothingToRemindError'],
    ['someone with no profile yet', { progress: 'no_profile' as const }, 'OnboardingNothingToRemindError'],
    // Approved before a check became required: told in the app, not by this mail.
    ['someone already approved', { progress: { ...progress, approved: true } }, 'OnboardingAlreadyApprovedError']
  ])('never mails %s', async (_label, input, tag) => {
    const { program, sent, recorded } = setup(input);
    const exit = await run(program);
    expect(failureTag(exit)).toBe(tag);
    expect(sent).toHaveLength(0);
    expect(recorded).toHaveLength(0);
  });

  it('reports a failed send and logs no outreach for it', async () => {
    const { program, recorded } = setup({
      send: () => Effect.fail(new MailerError({ cause: 'resend down' } as never))
    });
    expect(failureTag(await run(program))).toBe('OnboardingReminderSendError');
    expect(recorded).toHaveLength(0);
  });

  it('refuses a malformed id without touching anything', async () => {
    const exit = await run(
      sendReminderProgram({
        adminUserId: 'admin-1',
        userId: '../etc',
        uiOrigin: 'https://app.poppynz.com',
        loadProgress: () => Effect.succeed(progress)
      }).pipe(Effect.provide(Layer.mergeAll(makeAdminOnboardingRepoTest({}), makeMailerTest({}))))
    );
    expect(failureTag(exit)).toBe('OnboardingApplicantNotFoundError');
  });
});

describe('logContactProgram', () => {
  const layer = (recorded: Array<unknown>, found = true) =>
    makeAdminOnboardingRepoTest({
      findReminderTarget: () => Effect.succeed(found ? target() : null),
      recordOutreach: (outreach) => {
        recorded.push(outreach);
        return Effect.succeed({ ...entry, kind: 'logged', method: outreach.method, note: outreach.note });
      }
    });

  it('records how the admin reached them, with a trimmed note', async () => {
    const recorded: Array<unknown> = [];
    const exit = await run(
      logContactProgram({ adminUserId: 'admin-1', userId: 'u1', body: { method: 'phone', note: '  Called, will finish tonight ' } }).pipe(
        Effect.provide(layer(recorded))
      )
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(recorded).toEqual([
      { userId: 'u1', adminUserId: 'admin-1', kind: 'logged', method: 'phone', note: 'Called, will finish tonight' }
    ]);
  });

  it.each([
    [{ method: 'carrier pigeon' }],
    [{}],
    [{ method: 'text', note: 'x'.repeat(2001) }],
    [null]
  ])('rejects %j', async (body) => {
    const recorded: Array<unknown> = [];
    const exit = await run(
      logContactProgram({ adminUserId: 'admin-1', userId: 'u1', body }).pipe(Effect.provide(layer(recorded)))
    );
    expect(failureTag(exit)).toBe('InvalidOnboardingContactError');
    expect(recorded).toHaveLength(0);
  });

  it('logs a contact for someone with no reminder row without making one', async () => {
    // `ensureUnsubscribeToken` is not stubbed here: calling it would fail the run.
    const recorded: Array<unknown> = [];
    const exit = await run(
      logContactProgram({ adminUserId: 'admin-1', userId: 'u1', body: { method: 'phone' } }).pipe(
        Effect.provide(
          makeAdminOnboardingRepoTest({
            findReminderTarget: () => Effect.succeed(target({ unsubscribeToken: null })),
            recordOutreach: () => {
              recorded.push('logged');
              return Effect.succeed({ ...entry, kind: 'logged' });
            }
          })
        )
      )
    );
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(recorded).toHaveLength(1);
  });

  it('refuses someone who is not a family or helper', async () => {
    const exit = await run(
      logContactProgram({ adminUserId: 'admin-1', userId: 'u1', body: { method: 'email' } }).pipe(
        Effect.provide(layer([], false))
      )
    );
    expect(failureTag(exit)).toBe('OnboardingApplicantNotFoundError');
  });
});

describe('listOutreachProgram', () => {
  it('returns the history newest first, as the repo gives it', async () => {
    const exit = await run(
      listOutreachProgram('u1').pipe(
        Effect.provide(makeAdminOnboardingRepoTest({ listOutreach: () => Effect.succeed([entry]) }))
      )
    );
    expect(Exit.isSuccess(exit) && exit.value).toEqual({
      outreach: [{ ...entry, createdAt: day(10).toISOString() }]
    });
  });
});

describe('applicantProgram', () => {
  const stage: ApplicantStage = {
    steps: [],
    nextStep: 'needs',
    completed: 1,
    total: 5,
    complete: false
  };

  it('returns one person as the list shows them, with their contact history', async () => {
    const asked: Array<string> = [];
    const exit = await run(
      applicantProgram('u1', () => Effect.succeed(stage)).pipe(
        Effect.provide(
          makeAdminOnboardingRepoTest({
            findApplicant: (userId) => {
              asked.push(userId);
              return Effect.succeed(
                row({ firstName: 'Ana', lastName: 'Roy', submittedAt: day(3), remindersSent: 2 })
              );
            },
            listOutreach: () => Effect.succeed([entry])
          })
        )
      )
    );
    expect(asked).toEqual(['u1']);
    expect(Exit.isSuccess(exit) && exit.value).toMatchObject({
      applicant: {
        userId: 'u1',
        name: 'Ana Roy',
        stage,
        dates: { signedUp: day(1).toISOString(), submitted: day(3).toISOString(), approved: null },
        reminders: { sent: 2, unsubscribed: false, bounced: false }
      },
      outreach: [{ ...entry, createdAt: day(10).toISOString() }]
    });
  });

  it('finds nobody for an admin, an unknown id or a malformed one', async () => {
    for (const userId of ['admin-1', 'nope', '../etc', '']) {
      const exit = await run(
        applicantProgram(userId, () => Effect.succeed(stage)).pipe(
          Effect.provide(makeAdminOnboardingRepoTest({}))
        )
      );
      expect(failureTag(exit)).toBe('OnboardingApplicantNotFoundError');
    }
  });

  it('reports a database failure as unavailable', async () => {
    const exit = await run(
      applicantProgram('u1', () => Effect.succeed(stage)).pipe(
        Effect.provide(
          makeAdminOnboardingRepoTest({
            findApplicant: () => Effect.fail(new SqlError({ cause: 'down', message: 'down' }))
          })
        )
      )
    );
    expect(failureTag(exit)).toBe('AdminOnboardingRepoError');
  });
});

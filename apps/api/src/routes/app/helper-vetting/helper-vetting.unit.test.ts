import { SqlError } from '@effect/sql/SqlError';
import {
  DBNotFoundError,
  EmptyVouchRepoTest,
  makeApplicantInterviewRepoTest,
  makeInMemoryApplicantInterviewRepo,
  makeInMemoryPlatformSettingsRepo,
  makeSessionRepoTest,
  makeUserRepoTest,
  platformSettingKeys,
  type Session,
  type User
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest, type UserAndSession } from '@/api/lib/effect-auth';
import {
  confirmInterviewProgram,
  confirmInterviewRouteProgram,
  getHelperVettingSettingsRouteProgram,
  getMyVettingProgram,
  getMyVettingRouteProgram,
  undoInterviewProgram,
  undoInterviewRouteProgram,
  updateHelperVettingSettingsRouteProgram
} from './helper-vetting.handler';

const account = (overrides: Partial<User> = {}): User => ({
  id: 'admin-1',
  name: 'Kay Admin',
  email: 'kay@example.com',
  emailVerified: true,
  image: null,
  createdAt: new Date('2026-01-02T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  isAnonymous: false,
  role: 'admin',
  banned: false,
  banReason: null,
  banExpires: null,
  phoneNumber: null,
  phoneNumberVerified: null,
  ...overrides
});

const admin = account();
const helper = account({ id: 'helper-1', name: 'Hana Helper', role: 'service-provider' });
const family = account({ id: 'family-1', name: 'Fiona Family', role: 'family' });
const users = [admin, helper, family];

const session = (userId: string): Session => ({
  id: 'session-1',
  expiresAt: new Date('2099-01-01T00:00:00.000Z'),
  token: 'token',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  ipAddress: null,
  userAgent: null,
  userId,
  impersonatedBy: null,
  activeOrganizationId: null
});

const asSession = (user: User): UserAndSession => ({
  user: user as never,
  session: session(user.id)
});

const BOOKING_URL = 'https://calendly.com/poppynz/onboarding';

const makeLayer = (
  options: {
    signedIn?: User;
    hasPermission?: boolean;
    checked?: Array<unknown>;
    settings?: ReturnType<typeof makeInMemoryPlatformSettingsRepo>;
    interviews?: ReturnType<typeof makeInMemoryApplicantInterviewRepo>;
    interviewRepoFails?: boolean;
  } = {}
) => {
  const signedIn = options.signedIn ?? admin;
  return Layer.mergeAll(
    makeAuthServiceTest({
      getSession: () =>
        Effect.succeed({ user: { id: signedIn.id }, session: { id: 'session-1' } }),
      userHasPermission: (_headers, permissions) => {
        options.checked?.push(permissions);
        return Effect.succeed(options.hasPermission ?? true);
      }
    }),
    makeUserRepoTest({
      findById: (id) => {
        const found = users.find((user) => user.id === id);
        return found
          ? Effect.succeed(found)
          : Effect.fail(new DBNotFoundError({ entity: 'user', value: id }));
      },
      findByEmail: () => Effect.die('not used')
    }),
    makeSessionRepoTest({ findById: () => Effect.succeed(session(signedIn.id)) }),
    EmptyVouchRepoTest,
    (options.settings ?? makeInMemoryPlatformSettingsRepo()).layer,
    options.interviewRepoFails
      ? makeApplicantInterviewRepoTest({
          findLive: () => Effect.fail(new SqlError({ message: 'down' })),
          listLiveForApplicants: () => Effect.fail(new SqlError({ message: 'down' })),
          confirm: () => Effect.fail(new SqlError({ message: 'down' })),
          undo: () => Effect.fail(new SqlError({ message: 'down' }))
        })
      : (options.interviews ?? makeInMemoryApplicantInterviewRepo()).layer
  );
};

const failureOf = <A, E>(exit: Exit.Exit<A, E>) => {
  if (!Exit.isFailure(exit)) throw new Error('Expected effect to fail');
  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) throw new Error('Expected typed failure');
  return failure.value as { _tag: string };
};

describe("GET /helper-vetting/me (the helper's own status)", () => {
  it('shows a new helper they are not vetted yet, with the booking link', async () => {
    const result = await Effect.runPromise(
      getMyVettingProgram(asSession(helper)).pipe(
        Effect.provide(
          makeLayer({
            settings: makeInMemoryPlatformSettingsRepo({
              [platformSettingKeys.onboardingCallBookingUrl]: BOOKING_URL
            })
          })
        )
      )
    );
    expect(result).toEqual({
      applies: true,
      bookingUrl: BOOKING_URL,
      vetting: {
        vouchedByFamilies: 0,
        vouchedByHelpers: 0,
        metOnCall: false,
        metOnCallAt: null,
        satisfied: false,
        via: null
      }
    });
  });

  it('has no booking link until an admin sets one', async () => {
    const result = await Effect.runPromise(
      getMyVettingProgram(asSession(helper)).pipe(Effect.provide(makeLayer()))
    );
    expect(result.bookingUrl).toBeNull();
  });

  it('does not apply to families', async () => {
    const result = await Effect.runPromise(
      getMyVettingProgram(asSession(family)).pipe(Effect.provide(makeLayer()))
    );
    expect(result).toEqual({ applies: false, vetting: null, bookingUrl: null });
  });

  it('requires vouch read permission', async () => {
    const checked: Array<unknown> = [];
    const exit = await Effect.runPromiseExit(
      getMyVettingRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ signedIn: helper, hasPermission: false, checked }))
      )
    );
    expect(failureOf(exit)._tag).toBe('ForbiddenError');
    expect(checked).toEqual([{ vouch: ['read'] }]);
  });

  it('translates repo failures', async () => {
    const exit = await Effect.runPromiseExit(
      getMyVettingProgram(asSession(helper)).pipe(
        Effect.provide(makeLayer({ interviewRepoFails: true }))
      )
    );
    expect(failureOf(exit)._tag).toBe('HelperVettingRepoError');
  });
});

describe('/helper-vetting/settings (the booking link)', () => {
  it('stores an https booking link and reads it back', async () => {
    const settings = makeInMemoryPlatformSettingsRepo();
    const result = await Effect.runPromise(
      updateHelperVettingSettingsRouteProgram(
        new Headers(),
        Effect.succeed({ bookingUrl: `  ${BOOKING_URL}  ` })
      ).pipe(Effect.provide(makeLayer({ settings })))
    );
    expect(result.bookingUrl).toBe(BOOKING_URL);
    expect(settings.audit).toEqual([
      {
        key: 'onboarding_call_booking_url',
        before: null,
        after: BOOKING_URL,
        actorUserId: 'admin-1'
      }
    ]);
    const read = await Effect.runPromise(
      getHelperVettingSettingsRouteProgram(new Headers()).pipe(
        Effect.provide(makeLayer({ settings }))
      )
    );
    expect(read.bookingUrl).toBe(BOOKING_URL);
  });

  it('clears the link with null or an empty string', async () => {
    for (const bookingUrl of [null, '']) {
      const settings = makeInMemoryPlatformSettingsRepo({
        [platformSettingKeys.onboardingCallBookingUrl]: BOOKING_URL
      });
      const result = await Effect.runPromise(
        updateHelperVettingSettingsRouteProgram(new Headers(), Effect.succeed({ bookingUrl })).pipe(
          Effect.provide(makeLayer({ settings }))
        )
      );
      expect(result.bookingUrl).toBeNull();
      expect(settings.rows.get('onboarding_call_booking_url')?.value).toBe('');
    }
  });

  it('refuses a link that is not https', async () => {
    for (const bookingUrl of ['http://calendly.com/x', 'calendly.com/x', 'javascript:alert(1)']) {
      const exit = await Effect.runPromiseExit(
        updateHelperVettingSettingsRouteProgram(new Headers(), Effect.succeed({ bookingUrl })).pipe(
          Effect.provide(makeLayer())
        )
      );
      expect(failureOf(exit)._tag).toBe('RequestValidationError');
    }
  });

  it('is governed by the approval-request review permission', async () => {
    const checked: Array<unknown> = [];
    const exit = await Effect.runPromiseExit(
      updateHelperVettingSettingsRouteProgram(
        new Headers(),
        Effect.succeed({ bookingUrl: BOOKING_URL })
      ).pipe(Effect.provide(makeLayer({ hasPermission: false, checked })))
    );
    expect(failureOf(exit)._tag).toBe('ForbiddenError');
    expect(checked).toEqual([{ approvalRequest: ['review'] }]);
  });
});

describe('/helper-vetting/:userId/interview ("I met this helper on a call")', () => {
  it('vets the helper and keeps the internal note', async () => {
    const interviews = makeInMemoryApplicantInterviewRepo();
    const result = await Effect.runPromise(
      confirmInterviewProgram('admin-1', 'helper-1', 'Met on Zoom, lovely').pipe(
        Effect.provide(makeLayer({ interviews }))
      )
    );
    expect(result).toMatchObject({ metOnCall: true, satisfied: true, via: 'interview' });
    expect(interviews.rows).toEqual([
      expect.objectContaining({
        applicantUserId: 'helper-1',
        confirmedByUserId: 'admin-1',
        note: 'Met on Zoom, lovely',
        deletedAt: null
      })
    ]);
  });

  it('is idempotent: confirming twice keeps one live interview', async () => {
    const interviews = makeInMemoryApplicantInterviewRepo();
    const layer = makeLayer({ interviews });
    await Effect.runPromise(confirmInterviewProgram('admin-1', 'helper-1', null).pipe(Effect.provide(layer)));
    await Effect.runPromise(confirmInterviewProgram('admin-1', 'helper-1', null).pipe(Effect.provide(layer)));
    expect(interviews.rows).toHaveLength(1);
  });

  it('undo soft-deletes the interview and the helper is no longer vetted by it', async () => {
    const interviews = makeInMemoryApplicantInterviewRepo();
    const layer = makeLayer({ interviews });
    await Effect.runPromise(confirmInterviewProgram('admin-1', 'helper-1', null).pipe(Effect.provide(layer)));
    const result = await Effect.runPromise(
      undoInterviewProgram('admin-1', 'helper-1').pipe(Effect.provide(layer))
    );
    expect(result).toMatchObject({ metOnCall: false, satisfied: false });
    expect(interviews.rows).toHaveLength(1);
    expect(interviews.rows[0]).toMatchObject({ deletedByUserId: 'admin-1' });
    expect(interviews.rows[0]?.deletedAt).toBeInstanceOf(Date);
  });

  it('only interviews helpers: a family or an unknown user is not found', async () => {
    for (const userId of ['family-1', 'nobody', '  ']) {
      const exit = await Effect.runPromiseExit(
        confirmInterviewProgram('admin-1', userId, null).pipe(Effect.provide(makeLayer()))
      );
      expect(failureOf(exit)._tag).toBe('InterviewApplicantNotFoundError');
    }
  });

  it('translates repo failures', async () => {
    const exit = await Effect.runPromiseExit(
      confirmInterviewProgram('admin-1', 'helper-1', null).pipe(
        Effect.provide(makeLayer({ interviewRepoFails: true }))
      )
    );
    expect(failureOf(exit)._tag).toBe('HelperVettingRepoError');
  });

  it('refuses a note over the length limit', async () => {
    const exit = await Effect.runPromiseExit(
      confirmInterviewRouteProgram(
        new Headers(),
        'helper-1',
        Effect.succeed({ note: 'x'.repeat(1001) })
      ).pipe(Effect.provide(makeLayer()))
    );
    expect(failureOf(exit)._tag).toBe('RequestValidationError');
  });

  it('confirm and undo are governed by the approval-request review permission', async () => {
    for (const run of [
      confirmInterviewRouteProgram(new Headers(), 'helper-1', Effect.succeed({})),
      undoInterviewRouteProgram(new Headers(), 'helper-1')
    ]) {
      const checked: Array<unknown> = [];
      const exit = await Effect.runPromiseExit(
        run.pipe(Effect.provide(makeLayer({ hasPermission: false, checked })))
      );
      expect(failureOf(exit)._tag).toBe('ForbiddenError');
      expect(checked).toEqual([{ approvalRequest: ['review'] }]);
    }
  });
});

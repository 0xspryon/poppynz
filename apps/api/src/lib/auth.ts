import { betterAuth } from 'better-auth';
import { LeveledConsoleLogger, reportCause } from '@repo/observability';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { rememberDevSignInCode } from './dev-sign-in-codes';
import {
  disabledAuthPaths,
  SIGN_IN_CODE_TTL_SECONDS,
  signInCodeLink,
  signInCodeOptions
} from './sign-in-code';
import { admin } from 'better-auth/plugins';
import { apiKey } from '@better-auth/api-key';
import { organization } from 'better-auth/plugins';
import { i18n } from '@better-auth/i18n';
import { openAPI } from 'better-auth/plugins';
import { roles, appAc } from './auth-roles';
import { impersonationRestore } from './impersonation-restore';
import { impersonationConfig } from '@repo/env';
import { resolveUiOrigin, trustedUiOrigins } from './ui-origin';
import {
  ApprovalRepoDefault,
  db,
  FamilySearchOutboxRepoDefault,
  ProviderSearchOutboxRepoDefault,
  ReferralRepo,
  ReferralRepoDefault,
  SignupIntentRepo,
  SignupIntentRepoDefault,
  UserProfileRepo,
  UserProfileRepoDefault,
  UserRepoDefault,
  VouchRepoDefault
} from '@repo/db';
import { NotificationHubLive } from '@repo/notify';
import { FamilySearchQueueLive, ProviderSearchQueueLive } from '@repo/queue';
import { Cause, Data, Effect, Exit, Layer, ManagedRuntime, Option } from 'effect';
import { Mailer, MailerLive, sendMailBestEffort } from './mailer';
import { emailMailLocale, requestMailLocale, userMailLocale } from './mail-locale';
import { scheduleFamilySearchReconcile } from './family-search-jobs';
import { scheduleProviderSearchReconcile } from './provider-search-jobs';

export class SignupHookDbError extends Data.TaggedError('SignupHookDbError')<{
  cause: unknown;
}> {}

const AuthHookLive = Layer.mergeAll(
  SignupIntentRepoDefault,
  UserProfileRepoDefault,
  // The sign-in code mail finds an existing user's language by email.
  UserRepoDefault,
  ReferralRepoDefault,
  ProviderSearchOutboxRepoDefault,
  ProviderSearchQueueLive,
  FamilySearchOutboxRepoDefault,
  FamilySearchQueueLive,
  MailerLive,
  // Starting the vouch an inviter offered, when the helper they invited joins.
  VouchRepoDefault,
  ApprovalRepoDefault,
  NotificationHubLive
);
const authHookRuntime = ManagedRuntime.make(Layer.merge(AuthHookLive, LeveledConsoleLogger));

export const applySignupIntentToUserEffect = <TUser extends { email: string }>(user: TUser) =>
  Effect.gen(function* () {
    const signupIntentRepo = yield* SignupIntentRepo;
    const intent = yield* signupIntentRepo
      .findValidByEmail(user.email)
      .pipe(Effect.mapError((cause) => new SignupHookDbError({ cause })));

    if (!intent) {
      return user;
    }

    return {
      ...user,
      role: intent.role
    };
  });

export const createProfileAndConsumeSignupIntentEffect = (user: { id: string; email: string }) =>
  Effect.gen(function* () {
    const signupIntentRepo = yield* SignupIntentRepo;
    const userProfileRepo = yield* UserProfileRepo;
    const referralRepo = yield* ReferralRepo;

    // Any pending referral invites for this email are now "joined".
    yield* referralRepo
      .markJoinedByEmail(user.email, user.id)
      .pipe(Effect.mapError((cause) => new SignupHookDbError({ cause })));
    const intent = yield* signupIntentRepo
      .findValidByEmail(user.email)
      .pipe(Effect.mapError((cause) => new SignupHookDbError({ cause })));

    if (!intent) {
      return;
    }

    yield* userProfileRepo
      .create({ userId: user.id, language: intent.language })
      .pipe(Effect.mapError((cause) => new SignupHookDbError({ cause })));

    yield* signupIntentRepo
      .consumeByEmail(user.email)
      .pipe(Effect.mapError((cause) => new SignupHookDbError({ cause })));
  });

const runSignupHookEffect = async <A>(exitPromise: Promise<Exit.Exit<A, unknown>>, fallback: A) => {
  const exit = await exitPromise;

  return Exit.match(exit, {
    onSuccess: (value) => value,
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);

      switch (
        Option.isSome(failure) &&
        typeof failure.value === 'object' &&
        failure.value !== null &&
        '_tag' in failure.value
          ? failure.value._tag
          : 'UnexpectedHookDefect'
      ) {
        case 'SignupHookDbError':
          reportCause(cause, { tags: { hook: 'signup', failure: 'SignupHookDbError' } });
          return fallback;
        case 'UnexpectedHookDefect':
          reportCause(cause, { tags: { hook: 'signup', failure: 'UnexpectedHookDefect' } });
          return fallback;
        default:
          reportCause(cause, { tags: { hook: 'signup', failure: 'unexpected' } });
          return fallback;
      }
    }
  });
};

/** Welcome mail with role-specific next steps, sent once when the user record
 * is created (i.e. when a new account's first sign-in code is used). Links are
 * built on the UI origin that initiated the request, like the code mail's, and
 * written in the language of the profile the signup just created (else the
 * request's). Best-effort: a mail failure must never fail account creation. */
export const sendWelcomeMailEffect = (
  user: { id: string; email: string; name?: string | null; role?: string | null },
  headers?: Headers
) => {
  const origin = resolveUiOrigin(headers ?? new Headers());
  const link = (path: string) => new URL(path, origin).toString();
  const name = user.name || null;
  const locale = userMailLocale(user.id, requestMailLocale(headers));

  if (user.role === 'family') {
    return sendMailBestEffort(
      'family welcome',
      Effect.all([Mailer, locale]).pipe(
        Effect.flatMap(([mailer, locale]) =>
          mailer.sendFamilyWelcome({
            email: user.email,
            name,
            profileLink: link('/family/profile'),
            needsLink: link('/family/needs'),
            documentsLink: link('/family/documents'),
            findLink: link('/family/find'),
            locale
          })
        )
      )
    );
  }

  if (user.role === 'service-provider') {
    return sendMailBestEffort(
      'provider welcome',
      Effect.all([Mailer, locale]).pipe(
        Effect.flatMap(([mailer, locale]) =>
          mailer.sendProviderWelcome({
            email: user.email,
            name,
            profileLink: link('/service-provider/profile'),
            documentsLink: link('/service-provider/documents'),
            servicesLink: link('/service-provider/services'),
            approvalLink: link('/service-provider/approval'),
            findLink: link('/service-provider/find'),
            locale
          })
        )
      )
    );
  }

  // Admins (and any future roles) get no onboarding mail.
  return Effect.void as Effect.Effect<void, never, Mailer | UserProfileRepo>;
};

/** Mails a user when an admin bans or unbans them. Keyed off the admin
 * endpoint paths so the lazy `banExpires` auto-unban (which also flips
 * `banned` back to false, from whatever endpoint touched the session) never
 * emails anyone. Written in the user's profile language (the request is the
 * admin's, so it says nothing about theirs). Best-effort: a mail failure must
 * not fail the admin call. */
export const notifyBanStatusChangeEffect = (
  user: { id: string; email: string; name?: string | null; banReason?: string | null },
  endpointPath: string | undefined,
  headers?: Headers
) => {
  if (endpointPath !== '/admin/ban-user' && endpointPath !== '/admin/unban-user') {
    return Effect.void as Effect.Effect<void, never, Mailer | UserProfileRepo>;
  }

  const name = user.name || null;
  const mailerAndLocale = Effect.all([Mailer, userMailLocale(user.id)]);
  return endpointPath === '/admin/ban-user'
    ? sendMailBestEffort(
        'account banned',
        mailerAndLocale.pipe(
          Effect.flatMap(([mailer, locale]) =>
            mailer.sendAccountBanned({
              email: user.email,
              name,
              reason: user.banReason ?? null,
              locale
            })
          )
        )
      )
    : sendMailBestEffort(
        'account unbanned',
        mailerAndLocale.pipe(
          Effect.flatMap(([mailer, locale]) =>
            mailer.sendAccountUnbanned({
              email: user.email,
              name,
              link: new URL('/auth/sign-in', resolveUiOrigin(headers ?? new Headers())).toString(),
              locale
            })
          )
        )
      );
};

export const auth = betterAuth({
  appName: 'Poppynz',
  // The UI apps allowed to call the auth API and receive its cookies.
  trustedOrigins: [...trustedUiOrigins],
  disabledPaths: [...disabledAuthPaths],
  emailAndPassword: {
    enabled: false
  },
  plugins: [
    admin({
      ac: appAc,
      roles,
      impersonationSessionDuration: Effect.runSync(impersonationConfig).sessionSeconds
    }),
    // Switches back to the admin's own session once an impersonation lapses.
    impersonationRestore(),
    openAPI(),
    apiKey(),
    organization(),
    i18n({
      translations: {
        fr: {
          USER_NOT_FOUND: 'Utilisateur non trouvé',
          INVALID_EMAIL_OR_PASSWORD: 'Email ou mot de passe invalide',
          INVALID_PASSWORD: 'Mot de passe invalide'
        },
        de: {
          USER_NOT_FOUND: 'Benutzer nicht gefunden',
          INVALID_EMAIL_OR_PASSWORD: 'Ungültige E-Mail oder Passwort',
          INVALID_PASSWORD: 'Ungültiges Passwort'
        }
      }
    }),
    emailOTP({
      ...signInCodeOptions,
      sendVerificationOTP: async ({ email, otp, type }, ctx) => {
        // Only sign-in codes exist here: every other OTP flow is disabled
        // (see disabledPaths) and there are no passwords to reset.
        if (type !== 'sign-in') {
          throw new Error(`Unsupported email OTP type: ${type}`);
        }
        // The mail's button opens the code page of the UI that asked for it.
        const uiOrigin = resolveUiOrigin(ctx?.headers ?? new Headers());
        const link = signInCodeLink(uiOrigin, email, otp);
        // Failures propagate so better-auth reports the send error instead of
        // silently succeeding while no mail goes out. The language lookup
        // itself never fails: an existing user's profile language, else the
        // request's (Paraglide cookie, then Accept-Language), else English.
        await authHookRuntime.runPromise(
          Effect.all([Mailer, emailMailLocale(email, requestMailLocale(ctx?.headers))]).pipe(
            Effect.flatMap(([mailer, locale]) =>
              mailer.sendSignInCode({
                email,
                code: otp,
                link,
                expiresInMinutes: SIGN_IN_CODE_TTL_SECONDS / 60,
                locale
              })
            )
          )
        );
        // Dev only: the check-email page's mock inbox fills this code in.
        rememberDevSignInCode(email, otp, link);
      }
    })
  ],
  databaseHooks: {
    user: {
      create: {
        before: async (user) => ({
          data: await runSignupHookEffect(
            authHookRuntime.runPromiseExit(applySignupIntentToUserEffect(user)),
            user
          )
        }),
        after: async (user, ctx) => {
          await runSignupHookEffect(
            authHookRuntime.runPromiseExit(createProfileAndConsumeSignupIntentEffect(user)),
            undefined
          );
          // The role was applied from the signup intent in the before hook, so
          // the created row already carries it.
          const created = user as {
            id: string;
            email: string;
            name?: string | null;
            role?: string | null;
          };
          await authHookRuntime.runPromise(
            sendWelcomeMailEffect(created, ctx?.headers ?? undefined)
          );
          // A helper whose inviter offered to vouch gets that vouch request
          // started. Imported here, not at the top: the vouch routes import
          // the auth module. Never blocks or fails the sign-up.
          const { startOfferedVouchesProgram } = await import(
            '@/api/routes/app/vouches/vouches.handler'
          );
          await authHookRuntime.runPromise(
            startOfferedVouchesProgram(
              {
                id: created.id,
                email: created.email,
                name: created.name ?? created.email,
                role: created.role ?? null
              },
              { uiOrigin: ctx?.headers ? resolveUiOrigin(ctx.headers) : trustedUiOrigins[0]! }
            ).pipe(
              Effect.catchAllCause((cause) =>
                Effect.sync(() =>
                  reportCause(cause, { tags: { hook: 'signup', failure: 'OfferedVouch' } })
                )
              )
            )
          );
        }
      },
      update: {
        // Fires for better-auth admin mutations (ban/unban, role changes).
        // A ban hides the provider instantly via the search path's DB gate;
        // the reconcile keeps the index itself in step — critically on UNBAN,
        // where the provider's document must be re-created to be searchable
        // again (lazy repair deletes it while they are banned).
        after: async (user, ctx) => {
          const updated = user as {
            id: string;
            email: string;
            name?: string | null;
            role?: string | null;
            banReason?: string | null;
          };
          await authHookRuntime.runPromise(
            notifyBanStatusChangeEffect(updated, ctx?.path, ctx?.headers ?? undefined)
          );
          if (updated.role === 'service-provider') {
            await authHookRuntime.runPromise(scheduleProviderSearchReconcile(updated.id));
          }
          if (updated.role === 'family') {
            await authHookRuntime.runPromise(scheduleFamilySearchReconcile(updated.id));
          }
        }
      }
    }
  },
  database: drizzleAdapter(db, {
    provider: 'pg' // or "mysql", "sqlite"
  })
});

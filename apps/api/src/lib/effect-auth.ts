import type { SqlError } from '@effect/sql/SqlError';
import {
  OnboardingMailRepo,
  OnboardingMailRepoDefault,
  type Session,
  SessionRepo,
  type User,
  UserRepo
} from '@repo/db';
import { Context, Data, Effect, Layer } from 'effect';
import { auth } from './auth';
import type { HonoContext, HonoEnv } from '../app-env';
import { isSupportedRole, type Role } from './auth-roles';
import { makeRecordApplicantActivity } from './onboarding-activity';

export type AuthSession = {
  user: {
    id: string;
  };
  session: {
    id: string;
  };
};

export type UserAndSession = {
  user: Omit<User, 'role'> & { role: Role | null };
  session: Session;
};

export type Permissions = Record<string, Array<string>>;

export class AuthProviderError extends Data.TaggedError('AuthProviderError')<{
  cause: unknown;
}> {}

export class AuthEntityLookupError extends Data.TaggedError('AuthEntityLookupError')<{
  cause: SqlError;
}> {}

export class UnauthorizedError extends Data.TaggedError('UnauthorizedError')<{}> {}

export class ForbiddenError extends Data.TaggedError('ForbiddenError')<{}> {}

export class AuthService extends Context.Tag('@api/lib/AuthService')<
  AuthService,
  {
    getSession: (headers: Headers) => Effect.Effect<AuthSession | null, AuthProviderError>;
    userHasPermission: (
      headers: Headers,
      permissions: Permissions
    ) => Effect.Effect<boolean, AuthProviderError>;
  }
>() {}

const AuthServiceLayer = Layer.effect(
  AuthService,
  Effect.map(OnboardingMailRepo, (repo) => {
    const recordActivity = makeRecordApplicantActivity(repo);
    return {
      getSession: (headers) =>
        Effect.tryPromise({
          try: async () => auth.api.getSession({ headers }),
          catch: (cause) => new AuthProviderError({ cause })
        }).pipe(
          Effect.tap((session) => (session ? recordActivity(session) : Effect.void)),
          Effect.map((session) =>
            session
              ? {
                  user: { id: session.user.id },
                  session: { id: session.session.id }
                }
              : null
          )
        ),
      userHasPermission: (headers, permissions) =>
        Effect.tryPromise({
          try: async () => {
            const result = await auth.api.userHasPermission({
              headers,
              body: { permissions }
            });

            return result.success;
          },
          catch: (cause) => new AuthProviderError({ cause })
        })
    };
  })
);

export const AuthServiceLive = AuthServiceLayer.pipe(Layer.provide(OnboardingMailRepoDefault));

export const makeAuthServiceTest = (implementation: Context.Tag.Service<AuthService>) =>
  Layer.succeed(AuthService, implementation);

export const authenticate = (headers: Headers) =>
  Effect.gen(function* () {
    const authService = yield* AuthService;
    const userRepo = yield* UserRepo;
    const sessionRepo = yield* SessionRepo;
    const authSession = yield* authService.getSession(headers);

    if (!authSession) {
      return yield* Effect.fail(new UnauthorizedError());
    }

    const [user, session] = yield* Effect.all(
      [
        userRepo.findById(authSession.user.id).pipe(
          Effect.catchTags({
            SqlError: (cause) => Effect.fail(new AuthEntityLookupError({ cause })),
            DBNotFoundError: () => Effect.fail(new UnauthorizedError())
          })
        ),
        sessionRepo.findById(authSession.session.id).pipe(
          Effect.catchTags({
            SqlError: (cause) => Effect.fail(new AuthEntityLookupError({ cause })),
            DBNotFoundError: () => Effect.fail(new UnauthorizedError())
          })
        )
      ],
      { concurrency: 'unbounded' }
    );
    // Banning already deletes the account's sessions and refuses new
    // sign-ins (better-auth's admin plugin). This covers what gets past that:
    // a session opened in the same moment, or a ban set straight in the
    // database. An admin looking at the account (impersonation) still can.
    if (isBanned(user, new Date()) && !session.impersonatedBy) {
      return yield* Effect.fail(new ForbiddenError());
    }
    return { user, session };
  });

/** Banned right now: a ban with an expiry date that has passed is over (the
 * plugin clears the flag at their next sign-in). */
export const isBanned = (user: Pick<User, 'banned' | 'banExpires'>, now: Date) =>
  user.banned === true && (!user.banExpires || user.banExpires.getTime() > now.getTime());

export const requirePermissions =
  (headers: Headers, permissions: Permissions) =>
  (userAndSession: { user: User; session: Session }) =>
    Effect.gen(function* () {
      const authService = yield* AuthService;
      const allowed = yield* authService.userHasPermission(headers, permissions);

      if (!allowed) {
        return yield* Effect.fail(new ForbiddenError());
      }
      const role = userAndSession.user.role;
      if (role && !isSupportedRole(role)) {
        yield* Effect.fail(new ForbiddenError());
      }
      return userAndSession as UserAndSession;
    });

export type AuthError =
  | Effect.Effect.Error<ReturnType<typeof authenticate>>
  | Effect.Effect.Error<ReturnType<ReturnType<typeof requirePermissions>>>;

export const isAuthError = (error: unknown): error is AuthError =>
  error instanceof AuthProviderError ||
  error instanceof AuthEntityLookupError ||
  error instanceof UnauthorizedError ||
  error instanceof ForbiddenError;

export function handleNever(c: HonoContext<HonoEnv>, _: never) {
  return c.json(
    { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'internal server error' } },
    500
  );
}

export const authErrorToResponse = (c: HonoContext<HonoEnv>, error: AuthError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
      return c.json(
        {
          error: {
            code: 'UNAUTHORIZED' as const,
            message: 'Authentication is required.'
          }
        },
        401
      );
    case 'ForbiddenError':
      return c.json(
        {
          error: {
            code: 'FORBIDDEN' as const,
            message: 'You do not have permission to access this resource.'
          }
        },
        403
      );
    case 'AuthProviderError':
      return c.json(
        {
          error: {
            code: 'AUTH_PROVIDER_FAILED' as const,
            message: 'Unable to verify authentication.'
          }
        },
        500
      );
    case 'AuthEntityLookupError':
      return c.json(
        {
          error: {
            code: 'AUTH_ENTITY_LOOKUP_FAILED' as const,
            message: 'Unable to verify authentication.'
          }
        },
        500
      );
    default:
      return handleNever(c, error);
  }
};

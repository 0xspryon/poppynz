import { makeSessionRepoTest, makeUserRepoTest, type Session, type User } from '@repo/db';
import { Effect, Exit, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { authenticate, makeAuthServiceTest } from './effect-auth';

const account = (overrides: Partial<User> = {}) =>
  ({ id: 'u1', role: 'family', banned: false, banExpires: null, ...overrides }) as User;

const layer = (user: User, impersonatedBy: string | null = null) =>
  Layer.mergeAll(
    makeAuthServiceTest({
      getSession: () => Effect.succeed({ user: { id: user.id }, session: { id: 's1' } }),
      userHasPermission: () => Effect.succeed(true)
    }),
    makeUserRepoTest({
      findById: () => Effect.succeed(user),
      findByEmail: () => Effect.succeed(user)
    }),
    makeSessionRepoTest({
      findById: () => Effect.succeed({ id: 's1', userId: user.id, impersonatedBy } as Session)
    })
  );

const run = (user: User, impersonatedBy: string | null = null) =>
  Effect.runPromiseExit(
    authenticate(new Headers()).pipe(Effect.provide(layer(user, impersonatedBy)))
  );
const failureTag = (exit: Exit.Exit<unknown, { _tag: string }>) =>
  Exit.isFailure(exit) && exit.cause._tag === 'Fail' ? exit.cause.error._tag : null;

describe('authenticate and bans', () => {
  it('lets an account in good standing through', async () => {
    expect(Exit.isSuccess(await run(account()))).toBe(true);
  });

  it('refuses a banned account that still holds a session', async () => {
    expect(failureTag(await run(account({ banned: true })))).toBe('ForbiddenError');
    const future = new Date(Date.now() + 60_000);
    expect(failureTag(await run(account({ banned: true, banExpires: future })))).toBe(
      'ForbiddenError'
    );
  });

  it('lets a ban that has run out through', async () => {
    const past = new Date(Date.now() - 60_000);
    expect(Exit.isSuccess(await run(account({ banned: true, banExpires: past })))).toBe(true);
  });

  it('still lets an admin look at a banned account by impersonating it', async () => {
    expect(Exit.isSuccess(await run(account({ banned: true }), 'admin-1'))).toBe(true);
  });
});

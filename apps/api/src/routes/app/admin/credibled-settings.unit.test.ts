import { SqlError } from '@effect/sql/SqlError';
import {
  makeInMemoryPlatformSettingsRepo,
  makeSessionRepoTest,
  makeUserRepoTest,
  PlatformSettingsRepo,
  type Session,
  type User
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import {
  getCredibledSettingsRouteProgram,
  MAX_ADMIN_FEE_CENTS,
  updateCredibledSettingsRouteProgram
} from './credibled-settings.handler';

const admin = (): User => ({
  id: 'admin-1',
  name: 'Alex Chen',
  email: 'alex@poppynz.com',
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
  phoneNumberVerified: null
});

const session = (): Session => ({
  id: 'session-1',
  expiresAt: new Date('2026-06-13T00:00:00.000Z'),
  token: 'token',
  createdAt: new Date('2026-06-12T00:00:00.000Z'),
  updatedAt: new Date('2026-06-12T00:00:00.000Z'),
  ipAddress: null,
  userAgent: null,
  userId: 'admin-1',
  impersonatedBy: null,
  activeOrganizationId: null
});

const authLayer = (options: { hasPermission?: boolean; checked?: Array<unknown> } = {}) =>
  Layer.mergeAll(
    makeAuthServiceTest({
      getSession: () => Effect.succeed({ user: { id: 'admin-1' }, session: { id: 'session-1' } }),
      userHasPermission: (_headers, permissions) => {
        options.checked?.push(permissions);
        return Effect.succeed(options.hasPermission ?? true);
      }
    }),
    makeUserRepoTest({
      findById: () => Effect.succeed(admin()),
      findByEmail: () => Effect.die('not used')
    }),
    makeSessionRepoTest({ findById: () => Effect.succeed(session()) })
  );

const failureOf = <A, E>(exit: Exit.Exit<A, E>) => {
  if (!Exit.isFailure(exit)) throw new Error('Expected effect to fail');
  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) throw new Error('Expected typed failure');
  return failure.value as { _tag: string };
};

describe('GET /admin/credibled-settings', () => {
  it('reports the env default while no admin has set a fee', async () => {
    const result = await Effect.runPromise(
      getCredibledSettingsRouteProgram(new Headers()).pipe(
        Effect.provide(Layer.merge(authLayer(), makeInMemoryPlatformSettingsRepo().layer))
      )
    );
    expect(result).toEqual({
      adminFeeCents: 500,
      defaultAdminFeeCents: 500,
      source: 'default',
      updatedAt: null
    });
  });

  it('reports the stored fee once set', async () => {
    const result = await Effect.runPromise(
      getCredibledSettingsRouteProgram(new Headers()).pipe(
        Effect.provide(
          Layer.merge(
            authLayer(),
            makeInMemoryPlatformSettingsRepo({ credibled_admin_fee_cents: 750 }).layer
          )
        )
      )
    );
    expect(result).toMatchObject({ adminFeeCents: 750, source: 'setting' });
  });

  it('needs the kycDocumentType read permission', async () => {
    const checked: Array<unknown> = [];
    const exit = await Effect.runPromiseExit(
      getCredibledSettingsRouteProgram(new Headers()).pipe(
        Effect.provide(
          Layer.merge(
            authLayer({ hasPermission: false, checked }),
            makeInMemoryPlatformSettingsRepo().layer
          )
        )
      )
    );
    expect(failureOf(exit)._tag).toBe('ForbiddenError');
    expect(checked).toEqual([{ kycDocumentType: ['read'] }]);
  });

  it('translates a database failure', async () => {
    const broken = Layer.succeed(PlatformSettingsRepo, {
      get: () => Effect.fail(new SqlError({ cause: 'down' })),
      set: () => Effect.die('not used')
    });
    const exit = await Effect.runPromiseExit(
      getCredibledSettingsRouteProgram(new Headers()).pipe(
        Effect.provide(Layer.merge(authLayer(), broken))
      )
    );
    expect(failureOf(exit)._tag).toBe('CredibledSettingsRepoError');
  });
});

describe('PUT /admin/credibled-settings', () => {
  it('stores the fee, audits who changed it, and returns the new value', async () => {
    const memory = makeInMemoryPlatformSettingsRepo({ credibled_admin_fee_cents: 500 });
    const result = await Effect.runPromise(
      updateCredibledSettingsRouteProgram(
        new Headers(),
        Effect.succeed({ adminFeeCents: 900 })
      ).pipe(Effect.provide(Layer.merge(authLayer(), memory.layer)))
    );
    expect(result).toMatchObject({ adminFeeCents: 900, source: 'setting' });
    expect(memory.audit).toEqual([
      { key: 'credibled_admin_fee_cents', before: 500, after: 900, actorUserId: 'admin-1' }
    ]);
  });

  it('accepts a zero fee', async () => {
    const result = await Effect.runPromise(
      updateCredibledSettingsRouteProgram(new Headers(), Effect.succeed({ adminFeeCents: 0 })).pipe(
        Effect.provide(Layer.merge(authLayer(), makeInMemoryPlatformSettingsRepo().layer))
      )
    );
    expect(result.adminFeeCents).toBe(0);
  });

  it.each([[-1], [12.5], [MAX_ADMIN_FEE_CENTS + 1], ['500'], [null]])(
    'rejects %p',
    async (adminFeeCents) => {
      const memory = makeInMemoryPlatformSettingsRepo();
      const exit = await Effect.runPromiseExit(
        updateCredibledSettingsRouteProgram(new Headers(), Effect.succeed({ adminFeeCents })).pipe(
          Effect.provide(Layer.merge(authLayer(), memory.layer))
        )
      );
      expect(failureOf(exit)._tag).toBe('RequestValidationError');
      expect(memory.audit).toEqual([]);
    }
  );

  it('needs the kycDocumentType write permission', async () => {
    const checked: Array<unknown> = [];
    const memory = makeInMemoryPlatformSettingsRepo();
    const exit = await Effect.runPromiseExit(
      updateCredibledSettingsRouteProgram(
        new Headers(),
        Effect.succeed({ adminFeeCents: 900 })
      ).pipe(
        Effect.provide(Layer.merge(authLayer({ hasPermission: false, checked }), memory.layer))
      )
    );
    expect(failureOf(exit)._tag).toBe('ForbiddenError');
    expect(checked).toEqual([{ kycDocumentType: ['write'] }]);
    expect(memory.audit).toEqual([]);
  });
});

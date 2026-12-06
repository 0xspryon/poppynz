import {
  DBNotFoundError,
  makeCheckOrderRepoTest,
  makeKycDocumentTypeRepoTest,
  makeSafetyAuditRepoTest,
  makeSessionRepoTest,
  makeUserRepoTest,
  type CheckOrder,
  type CheckOrderItem,
  type KycDocumentType,
  type SafetyAuditEventInput
} from '@repo/db';
import { SqlError } from '@effect/sql/SqlError';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import {
  adminWithReason,
  CheckOrderConflictError,
  CheckOrderNotFoundError,
  CheckOrderRepoError,
  cancelCheckOrderProgram,
  markCheckOrderItemNotApplicableProgram
} from './check-orders.handler';

const ORDER_ID = '0198a3b0-0000-7000-8000-0000000000c1';
const admin = { reason: 'Opened the USA check by mistake', actorUserId: 'admin-1' };

const order = (overrides: Partial<CheckOrder> = {}) =>
  ({
    id: ORDER_ID,
    userId: 'helper-1',
    status: 'in_progress',
    paymentId: 'pay-1',
    ...overrides
  }) as CheckOrder;
const item = (overrides: Partial<CheckOrderItem> = {}) =>
  ({
    id: 'item-1',
    orderId: ORDER_ID,
    documentTypeId: 'lifeguard',
    credibledCheckTypeValue: 'request_credential_verification',
    notApplicableAt: null,
    ...overrides
  }) as CheckOrderItem;

const layer = (options: {
  current?: CheckOrder | null;
  advanced?: CheckOrder | null;
  advanceError?: SqlError;
  items?: Array<CheckOrderItem>;
  isOptional?: boolean;
  marked?: CheckOrderItem | null;
  audited: Array<SafetyAuditEventInput>;
}) =>
  Layer.mergeAll(
    makeSafetyAuditRepoTest(options.audited),
    makeCheckOrderRepoTest({
      findById: (id) =>
        options.current === null
          ? Effect.fail(new DBNotFoundError({ entity: 'checkOrder', value: id }))
          : Effect.succeed(options.current ?? order()),
      advance: () =>
        options.advanceError
          ? Effect.fail(options.advanceError)
          : Effect.succeed(
              options.advanced === undefined ? order({ status: 'cancelled' }) : options.advanced
            ),
      listItems: () => Effect.succeed(options.items ?? [item()]),
      markItemNotApplicable: () =>
        Effect.succeed(
          options.marked === undefined
            ? item({ notApplicableAt: new Date('2026-12-05T00:00:00.000Z') })
            : options.marked
        )
    }),
    makeKycDocumentTypeRepoTest({
      listActive: () => Effect.succeed([]),
      findActiveById: () =>
        Effect.succeed({
          id: 'lifeguard',
          isOptional: options.isOptional ?? true
        } as KycDocumentType),
      create: () => Effect.die('not used'),
      update: () => Effect.die('not used'),
      softDelete: () => Effect.die('not used')
    })
  );

const failureOf = <E>(exit: Exit.Exit<unknown, E>) => {
  if (!Exit.isFailure(exit)) throw new Error('Expected a failure');
  const failure = Cause.failureOption(exit.cause);
  if (Option.isNone(failure)) throw new Error('Expected a typed failure');
  return failure.value;
};

describe('cancelCheckOrderProgram', () => {
  it('voids an open order and audits who, why and which order', async () => {
    const audited: Array<SafetyAuditEventInput> = [];
    const result = await Effect.runPromise(
      cancelCheckOrderProgram(ORDER_ID, admin).pipe(Effect.provide(layer({ audited })))
    );
    expect(result).toEqual({ id: ORDER_ID, status: 'cancelled', wasPaid: true });
    expect(audited).toEqual([
      {
        userId: 'helper-1',
        actorUserId: 'admin-1',
        action: 'order_cancelled',
        checkOrderId: ORDER_ID,
        reason: admin.reason
      }
    ]);
  });

  it('refuses an order that is no longer open, and audits nothing', async () => {
    const audited: Array<SafetyAuditEventInput> = [];
    const exit = await Effect.runPromiseExit(
      cancelCheckOrderProgram(ORDER_ID, admin).pipe(
        Effect.provide(layer({ advanced: null, audited }))
      )
    );
    expect(failureOf(exit)).toBeInstanceOf(CheckOrderConflictError);
    expect(audited).toEqual([]);
  });

  it('answers a malformed or unknown id with not found', async () => {
    for (const [id, current] of [
      ['not-a-uuid', undefined],
      [ORDER_ID, null]
    ] as const) {
      const exit = await Effect.runPromiseExit(
        cancelCheckOrderProgram(id, admin).pipe(Effect.provide(layer({ current, audited: [] })))
      );
      expect(failureOf(exit)).toBeInstanceOf(CheckOrderNotFoundError);
    }
  });

  it('translates a database failure', async () => {
    const exit = await Effect.runPromiseExit(
      cancelCheckOrderProgram(ORDER_ID, admin).pipe(
        Effect.provide(
          layer({
            advanceError: new SqlError({ cause: new Error('down'), message: 'down' }),
            audited: []
          })
        )
      )
    );
    expect(failureOf(exit)).toBeInstanceOf(CheckOrderRepoError);
  });
});

describe('markCheckOrderItemNotApplicableProgram', () => {
  it('marks an optional check not applicable and audits it', async () => {
    const audited: Array<SafetyAuditEventInput> = [];
    const result = await Effect.runPromise(
      markCheckOrderItemNotApplicableProgram(ORDER_ID, 'item-1', admin).pipe(
        Effect.provide(layer({ audited }))
      )
    );
    expect(result.notApplicableAt).toBe('2026-12-05T00:00:00.000Z');
    expect(audited).toEqual([
      expect.objectContaining({
        action: 'item_not_applicable',
        checkOrderId: ORDER_ID,
        checkOrderItemId: 'item-1',
        actorUserId: 'admin-1'
      })
    ]);
  });

  it('refuses a required check', async () => {
    const exit = await Effect.runPromiseExit(
      markCheckOrderItemNotApplicableProgram(ORDER_ID, 'item-1', admin).pipe(
        Effect.provide(layer({ isOptional: false, audited: [] }))
      )
    );
    expect(failureOf(exit)).toMatchObject({
      _tag: 'CheckOrderConflictError',
      message: 'Only optional checks can be marked not applicable.'
    });
  });

  it('refuses a check already marked, and one not on the order', async () => {
    const already = await Effect.runPromiseExit(
      markCheckOrderItemNotApplicableProgram(ORDER_ID, 'item-1', admin).pipe(
        Effect.provide(layer({ marked: null, audited: [] }))
      )
    );
    expect(failureOf(already)).toBeInstanceOf(CheckOrderConflictError);

    const missing = await Effect.runPromiseExit(
      markCheckOrderItemNotApplicableProgram(ORDER_ID, 'item-9', admin).pipe(
        Effect.provide(layer({ audited: [] }))
      )
    );
    expect(failureOf(missing)).toBeInstanceOf(CheckOrderNotFoundError);
  });
});

describe('adminWithReason', () => {
  // Signed out: no session at all. The repos are never reached.
  const signedOut = Layer.mergeAll(
    makeAuthServiceTest({
      getSession: () => Effect.succeed(null),
      userHasPermission: () => Effect.succeed(false)
    } as never),
    makeUserRepoTest({} as never),
    makeSessionRepoTest({} as never)
  );
  const withBody = (json: () => Promise<unknown>) =>
    ({ req: { json } }) as unknown as HonoContext<HonoEnv>;

  it('checks who is asking before reading the body', async () => {
    const exit = await Effect.runPromiseExit(
      adminWithReason(
        withBody(async () => {
          throw new SyntaxError('not json');
        }),
        new Headers()
      ).pipe(Effect.provide(signedOut))
    );
    expect(failureOf(exit)).toMatchObject({ _tag: 'UnauthorizedError' });
  });
});

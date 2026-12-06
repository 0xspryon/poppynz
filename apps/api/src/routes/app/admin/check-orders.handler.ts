import type { SqlError } from '@effect/sql/SqlError';
import {
  CheckOrderRepo,
  KycDocumentTypeRepo,
  openCheckOrderStatuses,
  SafetyAuditRepo
} from '@repo/db';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  isAuthError,
  requirePermissions
} from '@/api/lib/effect-auth';
import {
  isRequestValidationError,
  parseJsonBody,
  requestValidationErrorToResponse,
  validateInput
} from '@/api/lib/schema-validator';

// Admin fixes for a mistaken Credibled order: void it, or mark one of its
// optional checks not applicable. Both need a reason and are audited. Voiding
// here stops the order counting in Poppynz; a placed order is also cancelled,
// and any refund issued, in Credibled and Stripe themselves.

export class CheckOrderNotFoundError extends Data.TaggedError('CheckOrderNotFoundError')<{}> {}
export class CheckOrderConflictError extends Data.TaggedError('CheckOrderConflictError')<{
  message: string;
}> {}
export class CheckOrderRepoError extends Data.TaggedError('CheckOrderRepoError')<{
  cause: SqlError;
}> {}

const inputError = {
  code: 'INVALID_CHECK_ORDER_INPUT',
  message: 'A reason is required.'
} as const;
const validateReason = validateInput(
  Schema.Struct({ reason: Schema.Trim.pipe(Schema.nonEmptyString(), Schema.maxLength(1000)) }),
  inputError
);
const isUuid = Schema.is(Schema.UUID);

/** Who is asking, then why: the admin and their reason for the audit log. */
export const adminWithReason = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    // Who is asking comes first: a signed-out or unauthorised caller learns
    // nothing about what a valid body looks like.
    const authenticated = yield* authenticate(headers);
    const admin = yield* requirePermissions(headers, { safetyVerification: ['review'] })(
      authenticated
    );
    const { reason } = yield* validateReason(yield* parseJsonBody(c, inputError));
    return { reason, actorUserId: admin.user.id };
  });

const repoError = (cause: SqlError) => new CheckOrderRepoError({ cause });

const findOrder = (orderId: string) =>
  Effect.gen(function* () {
    if (!isUuid(orderId)) return yield* Effect.fail(new CheckOrderNotFoundError());
    const orders = yield* CheckOrderRepo;
    return yield* orders.findById(orderId).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.fail(new CheckOrderNotFoundError()),
        SqlError: (cause) => Effect.fail(repoError(cause))
      })
    );
  });

export const cancelCheckOrderProgram = (
  orderId: string,
  input: { reason: string; actorUserId: string }
) =>
  Effect.gen(function* () {
    const order = yield* findOrder(orderId);
    const orders = yield* CheckOrderRepo;
    const cancelled = yield* orders
      .advance(order.id, { from: { status: openCheckOrderStatuses }, set: { status: 'cancelled' } })
      .pipe(Effect.mapError(repoError));
    if (cancelled === null) {
      return yield* Effect.fail(
        new CheckOrderConflictError({ message: 'This order is no longer open.' })
      );
    }
    const audit = yield* SafetyAuditRepo;
    yield* audit
      .record({
        userId: order.userId,
        actorUserId: input.actorUserId,
        action: 'order_cancelled',
        checkOrderId: order.id,
        reason: input.reason
      })
      .pipe(Effect.mapError(repoError));
    return { id: cancelled.id, status: cancelled.status, wasPaid: order.paymentId !== null };
  });

export const markCheckOrderItemNotApplicableProgram = (
  orderId: string,
  itemId: string,
  input: { reason: string; actorUserId: string }
) =>
  Effect.gen(function* () {
    const order = yield* findOrder(orderId);
    const orders = yield* CheckOrderRepo;
    const items = yield* orders.listItems(order.id).pipe(Effect.mapError(repoError));
    const item = items.find((candidate) => candidate.id === itemId);
    if (!item) return yield* Effect.fail(new CheckOrderNotFoundError());

    const types = yield* KycDocumentTypeRepo;
    const type = yield* types.findActiveById(item.documentTypeId).pipe(
      Effect.catchTags({
        DBNotFoundError: () => Effect.succeed(null),
        SqlError: (cause) => Effect.fail(repoError(cause))
      })
    );
    // A required check can't be waved away; it is decided on its own merits.
    if (type !== null && !type.isOptional) {
      return yield* Effect.fail(
        new CheckOrderConflictError({
          message: 'Only optional checks can be marked not applicable.'
        })
      );
    }
    const marked = yield* orders
      .markItemNotApplicable(order.id, item.id)
      .pipe(Effect.mapError(repoError));
    if (marked === null) {
      return yield* Effect.fail(
        new CheckOrderConflictError({ message: 'This check is already marked not applicable.' })
      );
    }
    const audit = yield* SafetyAuditRepo;
    yield* audit
      .record({
        userId: order.userId,
        actorUserId: input.actorUserId,
        action: 'item_not_applicable',
        checkOrderId: order.id,
        checkOrderItemId: item.id,
        reason: input.reason
      })
      .pipe(Effect.mapError(repoError));
    return { id: marked.id, notApplicableAt: marked.notApplicableAt?.toISOString() ?? null };
  });

const cancelRoute = (c: HonoContext<HonoEnv>, headers: Headers, orderId: string) =>
  adminWithReason(c, headers).pipe(
    Effect.flatMap((input) => cancelCheckOrderProgram(orderId, input))
  );
const notApplicableRoute = (
  c: HonoContext<HonoEnv>,
  headers: Headers,
  orderId: string,
  itemId: string
) =>
  adminWithReason(c, headers).pipe(
    Effect.flatMap((input) => markCheckOrderItemNotApplicableProgram(orderId, itemId, input))
  );

export type CheckOrderAdminError =
  | Effect.Effect.Error<ReturnType<typeof cancelRoute>>
  | Effect.Effect.Error<ReturnType<typeof notApplicableRoute>>;

const errorToResponse = (c: HonoContext<HonoEnv>, error: CheckOrderAdminError) => {
  if (isAuthError(error)) return authErrorToResponse(c, error);
  if (isRequestValidationError(error)) return requestValidationErrorToResponse(c, error);
  switch (error._tag) {
    case 'CheckOrderNotFoundError':
      return c.json(
        { error: { code: 'CHECK_ORDER_NOT_FOUND' as const, message: 'Order was not found.' } },
        404
      );
    case 'CheckOrderConflictError':
      return c.json(
        { error: { code: 'CHECK_ORDER_CONFLICT' as const, message: error.message } },
        409
      );
    case 'CheckOrderRepoError':
      return c.json(
        { error: { code: 'CHECK_ORDER_FAILED' as const, message: 'Unable to update the order.' } },
        500
      );
    default:
      return handleNever(c, error);
  }
};

const respond = <A extends object>(
  c: HonoContext<HonoEnv>,
  exit: Exit.Exit<A, CheckOrderAdminError>
) =>
  Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      return Option.isSome(failure)
        ? errorToResponse(c, failure.value)
        : c.json(
            {
              error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' }
            },
            500
          );
    }
  });

export async function cancelCheckOrderHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(cancelRoute(c, c.req.raw.headers, c.req.param('orderId') ?? ''));
  return respond(c, exit);
}

export async function markCheckOrderItemNotApplicableHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(
      notApplicableRoute(
        c,
        c.req.raw.headers,
        c.req.param('orderId') ?? '',
        c.req.param('itemId') ?? ''
      )
    );
  return respond(c, exit);
}

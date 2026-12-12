import * as PgDrizzle from '@effect/sql-drizzle/Pg';
import * as SqlClient from '@effect/sql/SqlClient';
import type { SqlError } from '@effect/sql/SqlError';
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  notInArray,
  sql,
  type InferInsertModel,
  type InferSelectModel
} from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { DBNotFoundError, DrizzleLive } from '../effect-db';
import { checkOrder, checkOrderItem, kycDocument, safetyVerification } from '../schema';
import {
  terminalSafetyVerificationStatuses,
  type SafetyVerification,
  type SafetyVerificationInsert
} from './safety-verification-repo';

export type CheckOrder = InferSelectModel<typeof checkOrder>;
export type CheckOrderInsert = InferInsertModel<typeof checkOrder>;
export type CheckOrderStatus = CheckOrder['status'];
export type CheckOrderRole = CheckOrder['role'];

export type CheckOrderItem = InferSelectModel<typeof checkOrderItem>;
export type CheckOrderItemInsert = InferInsertModel<typeof checkOrderItem>;
export type CheckOrderItemCreateInput = Pick<
  CheckOrderItemInsert,
  'orderId' | 'documentTypeId' | 'credibledCheckTypeValue' | 'costCents'
>;

export type CheckOrderCreateInput = Pick<CheckOrderInsert, 'userId' | 'role'> &
  Partial<Pick<CheckOrderInsert, 'status' | 'consentAt' | 'consentPolicyVersion'>>;

export type CheckOrderUpdateInput = Partial<
  Omit<CheckOrder, 'id' | 'userId' | 'role' | 'createdAt' | 'updatedAt'>
>;

/** Claiming an order for a charge is a compare-and-set: the caller names the
 * state it saw, and the claim only lands if nothing has moved since. */
export type CheckOrderClaimInput = {
  paymentId: string;
  from: { status: CheckOrderStatus; paymentId: string | null };
};

/** A guarded transition: `set` is applied only if the row is still in one of
 * the `from` states (and, when given, still carries that payment). Null means
 * it had already moved — the caller lost a race and must not assume its
 * write happened. */
export type CheckOrderAdvanceInput = {
  from: { status: CheckOrderStatus | ReadonlyArray<CheckOrderStatus>; paymentId?: string | null };
  set: CheckOrderUpdateInput;
};

export type CheckOrderOutcome = NonNullable<CheckOrder['outcome']>;

/** What Credibled concluded, as recorded on completion. `checks` are matched
 * to the order's items by check-type value; entries naming a check the order
 * does not hold are dropped. */
export type CheckOrderResultInput = {
  outcome: CheckOrderOutcome;
  score: string | null;
  checks: ReadonlyArray<{
    value: string | null;
    status: string | null;
    score: string | null;
    outcome: CheckOrderOutcome;
  }>;
};

/** Everything completion writes, atomically: the order closes with
 * Credibled's result on it and the verdict it produced is created in
 * review_required — whatever the result says. */
export type CheckOrderCompletionInput = {
  completedAt: Date;
  result: CheckOrderResultInput;
  verification: Pick<
    SafetyVerificationInsert,
    'consentAt' | 'consentPolicyVersion' | 'issuedOn' | 'expiresOn'
  >;
};

const outcomeSeverity: Record<CheckOrderOutcome, number> = {
  cleared: 0,
  inconclusive: 1,
  not_cleared: 2
};

/**
 * The result that counts for an order, leaving out checks an admin marked
 * not applicable: their findings are no longer evidence, so they can neither
 * clear nor hold up the applicant. With no per-check breakdown the overall
 * outcome stands; with every reported check marked not applicable, nothing
 * counts against the applicant.
 */
export const countingOutcome = (
  result: Pick<CheckOrderResultInput, 'outcome' | 'checks'>,
  items: ReadonlyArray<Pick<CheckOrderItem, 'credibledCheckTypeValue' | 'notApplicableAt'>>
): CheckOrderOutcome => {
  if (result.checks.length === 0) return result.outcome;
  const waived = new Set(
    items.filter((item) => item.notApplicableAt !== null).map((item) => item.credibledCheckTypeValue)
  );
  return result.checks
    .filter((check) => check.value === null || !waived.has(check.value))
    .reduce<CheckOrderOutcome>(
      (worst, check) =>
        outcomeSeverity[check.outcome] > outcomeSeverity[worst] ? check.outcome : worst,
      'cleared'
    );
};

/** The domestic criminal record check the safety gate rests on (Credibled's
 * `ca_crim_check` tiers). The international check covers history abroad, not
 * the record at home, so it never renews the verdict's dates. */
const domesticCriminalRecordCheckValues: ReadonlySet<string> = new Set([
  'request_enhanced_criminal_record_check',
  'request_criminal_record_check'
]);

/**
 * What a completed order changes on a verdict that already holds the live
 * slot (an admin attested the criminal record check while it was open).
 *
 * - Anything short of a clean result on the checks that still count sends it
 *   back to review.
 * - Credibled's consent is recorded where the verdict has none.
 * - A clean domestic criminal record check that still counts is fresher
 *   evidence than the attested upload, so its dates replace the verdict's when
 *   they run later. A clean result on other checks alone (the international
 *   one included) says nothing about the domestic record, so it leaves the
 *   dates alone.
 */
export const attachToLiveVerdict = (
  live: SafetyVerification,
  orderId: string,
  input: CheckOrderCompletionInput,
  items: ReadonlyArray<Pick<CheckOrderItem, 'credibledCheckTypeValue' | 'notApplicableAt'>>
): Partial<SafetyVerificationInsert> => {
  const clean = countingOutcome(input.result, items) === 'cleared';
  const coversDomesticRecord = items.some(
    (item) =>
      item.notApplicableAt === null &&
      domesticCriminalRecordCheckValues.has(item.credibledCheckTypeValue)
  );
  const { issuedOn, expiresOn } = input.verification;
  // An uploaded document's expiry is its own (a Vulnerable Sector Check
  // lapses on its date whatever a later criminal record check says), so a
  // clean Credibled result never moves it.
  const fresher =
    live.route !== 'uploaded_document' &&
    clean &&
    coversDomesticRecord &&
    !!issuedOn &&
    !!expiresOn &&
    (live.expiresOn === null || expiresOn > live.expiresOn);
  return {
    checkOrderId: live.checkOrderId ?? orderId,
    ...(clean ? {} : { status: 'review_required' as const }),
    ...(live.consentAt === null
      ? {
          consentAt: input.verification.consentAt,
          consentPolicyVersion: input.verification.consentPolicyVersion
        }
      : {}),
    ...(fresher ? { issuedOn, expiresOn } : {}),
    updatedAt: new Date()
  };
};

/** A finished order and its items, for the reviewing administrator. */
export type CheckOrderWithItems = CheckOrder & { items: Array<CheckOrderItem> };

/** Statuses that occupy the single open slot per (user, role). */
export const openCheckOrderStatuses: Array<CheckOrderStatus> = [
  'draft',
  'payment_pending',
  'paid',
  'invited',
  'in_progress'
];

/** Placed with Credibled and not yet finished — the reconcile poller's set. */
export const inFlightCheckOrderStatuses: Array<CheckOrderStatus> = ['invited', 'in_progress'];

export class CheckOrderRepo extends Context.Tag('@repo/db/CheckOrderRepo')<
  CheckOrderRepo,
  {
    findById: (id: string) => Effect.Effect<CheckOrder, SqlError | DBNotFoundError>;
    /** The one order occupying the open slot for this applicant and role, if
     * any. Finished orders are history and never returned here. */
    findOpen: (userId: string, role: CheckOrderRole) => Effect.Effect<CheckOrder | null, SqlError>;
    /** The order a payment was claimed for — how the settle path, which
     * starts from a payment, finds what the money was for. */
    findByPaymentId: (paymentId: string) => Effect.Effect<CheckOrder | null, SqlError>;
    /** Correlation for inbound Credibled webhooks — their payload carries no
     * external reference, so their uuid is the only key we have. */
    findByCredibledUuid: (uuid: string) => Effect.Effect<CheckOrder | null, SqlError>;
    create: (input: CheckOrderCreateInput) => Effect.Effect<CheckOrder, SqlError>;
    update: (
      id: string,
      input: CheckOrderUpdateInput
    ) => Effect.Effect<CheckOrder, SqlError | DBNotFoundError>;
    /** Moves an order into `payment_pending` with a payment attached, only if
     * it is still exactly as the caller last saw it. Null means somebody else
     * got there first — two concurrent order requests can never both charge. */
    claimForPayment: (
      id: string,
      input: CheckOrderClaimInput
    ) => Effect.Effect<CheckOrder | null, SqlError>;
    /** Compare-and-set for every state change that races something else: a
     * decline's revert against a re-claim, marking paid against a revert, a
     * vendor transition against a concurrent completion. Plain `update` is
     * for fields that carry no state (attempt counters, error notes). */
    advance: (
      id: string,
      input: CheckOrderAdvanceInput
    ) => Effect.Effect<CheckOrder | null, SqlError>;
    /** Closes an in-flight order, creates the verdict it produced, and records
     * each fetched check as a document — in one transaction. Null means the
     * order was not in flight (a duplicate webhook, or a poll racing a
     * delivery) and nothing was written. */
    complete: (
      id: string,
      input: CheckOrderCompletionInput
    ) => Effect.Effect<{ order: CheckOrder; verification: SafetyVerification } | null, SqlError>;
    /** Orders Credibled still owns. The reconcile poller walks these because a
     * dropped webhook is never redelivered. */
    listInFlight: () => Effect.Effect<Array<CheckOrder>, SqlError>;
    /** Paid for but not yet placed — recovered on worker boot in case the
     * queue job was lost between the charge and the order. */
    listAwaitingPlacement: () => Effect.Effect<Array<CheckOrder>, SqlError>;

    /** The basket: which Credibled checks this order will place. */
    listItems: (orderId: string) => Effect.Effect<Array<CheckOrderItem>, SqlError>;
    /** Orders with their items, in two queries — the review queue reads one
     * per verdict and must not fan out a query each. */
    listWithItems: (
      ids: ReadonlyArray<string>
    ) => Effect.Effect<Array<CheckOrderWithItems>, SqlError>;
    addItem: (input: CheckOrderItemCreateInput) => Effect.Effect<CheckOrderItem, SqlError>;
    removeItem: (
      orderId: string,
      itemId: string
    ) => Effect.Effect<CheckOrderItem, SqlError | DBNotFoundError>;
    /** Marks an item not applicable, once. Null when it already was (or is
     * not on that order). */
    markItemNotApplicable: (
      orderId: string,
      itemId: string
    ) => Effect.Effect<CheckOrderItem | null, SqlError>;
  }
>() {}

export const CheckOrderRepoLive = Layer.effect(
  CheckOrderRepo,
  Effect.gen(function* () {
    const db = yield* PgDrizzle.PgDrizzle;
    const sqlClient = yield* SqlClient.SqlClient;

    const oneOrNotFound = (id: string) => (rows: Array<CheckOrder>) =>
      rows[0]
        ? Effect.succeed(rows[0])
        : Effect.fail(new DBNotFoundError({ entity: 'checkOrder', value: id }));
    const firstOrNull = (rows: Array<CheckOrder>) => rows[0] ?? null;

    return {
      findById: (id) =>
        db
          .select()
          .from(checkOrder)
          .where(and(eq(checkOrder.id, id), isNull(checkOrder.deletedAt)))
          .limit(1)
          .pipe(Effect.flatMap(oneOrNotFound(id))),

      findOpen: (userId, role) =>
        db
          .select()
          .from(checkOrder)
          .where(
            and(
              eq(checkOrder.userId, userId),
              eq(checkOrder.role, role),
              isNull(checkOrder.deletedAt),
              inArray(checkOrder.status, openCheckOrderStatuses)
            )
          )
          .limit(1)
          .pipe(Effect.map(firstOrNull)),

      findByPaymentId: (paymentId) =>
        db
          .select()
          .from(checkOrder)
          .where(and(eq(checkOrder.paymentId, paymentId), isNull(checkOrder.deletedAt)))
          .limit(1)
          .pipe(Effect.map(firstOrNull)),

      findByCredibledUuid: (uuid) =>
        db
          .select()
          .from(checkOrder)
          .where(and(eq(checkOrder.credibledCheckUuid, uuid), isNull(checkOrder.deletedAt)))
          .limit(1)
          .pipe(Effect.map(firstOrNull)),

      create: (input) =>
        db
          .insert(checkOrder)
          .values(input)
          .returning()
          .pipe(Effect.map((rows) => rows[0])),

      update: (id, input) =>
        db
          .update(checkOrder)
          .set({ ...input, updatedAt: new Date() })
          .where(and(eq(checkOrder.id, id), isNull(checkOrder.deletedAt)))
          .returning()
          .pipe(Effect.flatMap(oneOrNotFound(id))),

      claimForPayment: (id, input) =>
        db
          .update(checkOrder)
          .set({ status: 'payment_pending', paymentId: input.paymentId, updatedAt: new Date() })
          .where(
            and(
              eq(checkOrder.id, id),
              isNull(checkOrder.deletedAt),
              eq(checkOrder.status, input.from.status),
              // `is not distinct from` so a null expectation matches a null
              // column — plain `=` would never match and the claim would
              // silently fail for every draft.
              sql`${checkOrder.paymentId} is not distinct from ${input.from.paymentId}`
            )
          )
          .returning()
          .pipe(Effect.map(firstOrNull)),

      advance: (id, input) => {
        const statuses = Array.isArray(input.from.status)
          ? (input.from.status as ReadonlyArray<CheckOrderStatus>)
          : [input.from.status as CheckOrderStatus];
        return db
          .update(checkOrder)
          .set({ ...input.set, updatedAt: new Date() })
          .where(
            and(
              eq(checkOrder.id, id),
              isNull(checkOrder.deletedAt),
              inArray(checkOrder.status, [...statuses]),
              input.from.paymentId === undefined
                ? undefined
                : sql`${checkOrder.paymentId} is not distinct from ${input.from.paymentId}`
            )
          )
          .returning()
          .pipe(Effect.map(firstOrNull));
      },

      complete: (id, input) =>
        sqlClient.withTransaction(
          Effect.gen(function* () {
            // The guarded update is the idempotency check: only an in-flight
            // order closes, so the second of two racing completions writes
            // nothing and, crucially, creates no second verdict.
            const closed = yield* db
              .update(checkOrder)
              .set({
                status: 'complete',
                completedAt: input.completedAt,
                outcome: input.result.outcome,
                credibledScore: input.result.score,
                updatedAt: new Date()
              })
              .where(
                and(
                  eq(checkOrder.id, id),
                  isNull(checkOrder.deletedAt),
                  inArray(checkOrder.status, inFlightCheckOrderStatuses)
                )
              )
              .returning();
            const order = closed[0];
            if (!order) {
              return null;
            }

            const items = yield* db
              .select()
              .from(checkOrderItem)
              .where(eq(checkOrderItem.orderId, order.id));

            // A verdict may already hold the live slot: an admin approved on an
            // attested criminal record check while this order was still open.
            // Attach the order to it rather than inserting a second live row
            // (the unique index would refuse it), and send anything short of a
            // clean result on the checks that still count back to review —
            // the helper drops out of search and can't be contacted or booked
            // until a person decides again.
            const [live] = yield* db
              .select()
              .from(safetyVerification)
              .where(
                and(
                  eq(safetyVerification.userId, order.userId),
                  eq(safetyVerification.role, order.role),
                  isNull(safetyVerification.deletedAt),
                  notInArray(safetyVerification.status, terminalSafetyVerificationStatuses)
                )
              )
              .limit(1);
            const created = live
              ? yield* db
                  .update(safetyVerification)
                  .set(attachToLiveVerdict(live, order.id, input, items))
                  .where(eq(safetyVerification.id, live.id))
                  .returning()
              : yield* db
                  .insert(safetyVerification)
                  .values({
                    userId: order.userId,
                    role: order.role,
                    // Never `verified`: a completed check is evidence, a person
                    // decides.
                    status: 'review_required',
                    route: 'credibled',
                    checkOrderId: order.id,
                    ...input.verification
                  })
                  .returning();

            // Every check the order fetched becomes a document, so the
            // applicant's checklist stops reading "missing" for evidence they
            // paid for. Nothing of the report is stored — only that the check
            // completed. An existing upload for the same type is left alone
            // unless it was rejected (or deleted), in which case the fetched
            // result supersedes it.
            for (const item of items) {
              const check = input.result.checks.find(
                (entry) => entry.value === item.credibledCheckTypeValue
              );
              if (check) {
                yield* db
                  .update(checkOrderItem)
                  .set({
                    outcome: check.outcome,
                    credibledStatus: check.status,
                    credibledScore: check.score
                  })
                  .where(eq(checkOrderItem.id, item.id));
              }

              // A check marked not applicable is no longer evidence on its way,
              // so it doesn't land on the checklist either.
              if (item.notApplicableAt !== null) continue;

              yield* db
                .insert(kycDocument)
                .values({
                  userId: order.userId,
                  documentTypeId: item.documentTypeId,
                  filename: null,
                  fileKey: null,
                  expiryDate: null,
                  status: 'submitted',
                  source: 'credibled',
                  reason: null,
                  deletedAt: null
                })
                .onConflictDoUpdate({
                  target: [kycDocument.userId, kycDocument.documentTypeId],
                  set: {
                    filename: null,
                    fileKey: null,
                    expiryDate: null,
                    status: 'submitted',
                    source: 'credibled',
                    reason: null,
                    reviewedBy: null,
                    reviewedAt: null,
                    uploadedBy: null,
                    deletedAt: null,
                    updatedAt: new Date()
                  },
                  setWhere: sql`${kycDocument.status} = 'rejected' or ${kycDocument.deletedAt} is not null`
                });
            }

            return { order, verification: created[0]! };
          })
        ),

      listInFlight: () =>
        db
          .select()
          .from(checkOrder)
          .where(
            and(
              isNull(checkOrder.deletedAt),
              isNotNull(checkOrder.credibledCheckUuid),
              inArray(checkOrder.status, inFlightCheckOrderStatuses)
            )
          ),

      listAwaitingPlacement: () =>
        db
          .select()
          .from(checkOrder)
          .where(
            and(
              isNull(checkOrder.deletedAt),
              eq(checkOrder.status, 'paid'),
              isNull(checkOrder.credibledCheckUuid)
            )
          ),

      listItems: (orderId) =>
        db
          .select()
          .from(checkOrderItem)
          .where(eq(checkOrderItem.orderId, orderId))
          .orderBy(checkOrderItem.createdAt),

      listWithItems: (ids) =>
        Effect.gen(function* () {
          if (ids.length === 0) {
            return [];
          }
          const orders = yield* db
            .select()
            .from(checkOrder)
            .where(inArray(checkOrder.id, [...ids]));
          const items = yield* db
            .select()
            .from(checkOrderItem)
            .where(inArray(checkOrderItem.orderId, [...ids]))
            .orderBy(checkOrderItem.createdAt);
          return orders.map((order) => ({
            ...order,
            items: items.filter((item) => item.orderId === order.id)
          }));
        }),

      addItem: (input) =>
        db
          .insert(checkOrderItem)
          .values(input)
          .returning()
          .pipe(Effect.map((rows) => rows[0])),

      markItemNotApplicable: (orderId, itemId) =>
        db
          .update(checkOrderItem)
          .set({ notApplicableAt: new Date() })
          .where(
            and(
              eq(checkOrderItem.id, itemId),
              eq(checkOrderItem.orderId, orderId),
              isNull(checkOrderItem.notApplicableAt)
            )
          )
          .returning()
          .pipe(Effect.map((rows) => rows[0] ?? null)),

      removeItem: (orderId, itemId) =>
        db
          .delete(checkOrderItem)
          .where(
            and(
              eq(checkOrderItem.id, itemId),
              // Scoped to the order so one applicant can't delete another's
              // basket item by guessing an id.
              eq(checkOrderItem.orderId, orderId)
            )
          )
          .returning()
          .pipe(
            Effect.flatMap((rows) =>
              rows[0]
                ? Effect.succeed(rows[0])
                : Effect.fail(new DBNotFoundError({ entity: 'checkOrderItem', value: itemId }))
            )
          )
    };
  })
);

export const CheckOrderRepoDefault = CheckOrderRepoLive.pipe(Layer.provide(DrizzleLive));

const notFound = () => Effect.fail(new DBNotFoundError({ entity: 'checkOrder', value: '' }));

const emptyCheckOrderRepo: Context.Tag.Service<CheckOrderRepo> = {
  findById: notFound,
  findOpen: () => Effect.succeed(null),
  findByPaymentId: () => Effect.succeed(null),
  findByCredibledUuid: () => Effect.succeed(null),
  create: () => notFound() as never,
  update: notFound,
  claimForPayment: () => Effect.succeed(null),
  advance: () => Effect.succeed(null),
  complete: () => Effect.succeed(null),
  listInFlight: () => Effect.succeed([]),
  listAwaitingPlacement: () => Effect.succeed([]),
  listItems: () => Effect.succeed([]),
  listWithItems: () => Effect.succeed([]),
  addItem: () => notFound() as never,
  removeItem: notFound,
  markItemNotApplicable: () => Effect.succeed(null)
};

/** Unspecified methods behave like an empty table. */
export const makeCheckOrderRepoTest = (
  implementation: Partial<Context.Tag.Service<CheckOrderRepo>>
) => Layer.succeed(CheckOrderRepo, { ...emptyCheckOrderRepo, ...implementation });

export const EmptyCheckOrderRepoTest = makeCheckOrderRepoTest({});

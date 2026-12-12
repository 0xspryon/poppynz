/**
 * The family's paid respite receipts (Kay, 2026-12-11):
 *
 *   GET  /billing/receipts/:paymentId              the receipt, or why not yet
 *   POST /billing/receipts/:paymentId/pdf          the same as a PDF; the
 *                                                  child's name, when an
 *                                                  administrator needs it, is
 *                                                  printed and never stored
 *   POST /billing/receipts/:paymentId/worker-form  asks our support team for a
 *                                                  funder's signed worker form
 *
 * Only the family who paid may use them (anyone else: not found).
 */
import type { SqlError } from '@effect/sql/SqlError';
import { careReceiptIssuer, careReceiptPdf, findCareReceipt } from '@repo/billing';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authenticate,
  authErrorToResponse,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import { Mailer } from '@/api/lib/mailer';
import {
  parseJsonBody,
  requestValidationErrorToResponse,
  validateInput
} from '@/api/lib/schema-validator';

export class CareReceiptRepoError extends Data.TaggedError('CareReceiptRepoError')<{
  cause: SqlError;
}> {}
export class CareReceiptNotFoundError extends Data.TaggedError('CareReceiptNotFoundError')<{}> {}
export class CareReceiptNotReadyError extends Data.TaggedError('CareReceiptNotReadyError')<{
  reason: string;
}> {}
export class WorkerFormSendError extends Data.TaggedError('WorkerFormSendError')<{
  cause: unknown;
}> {}
/** Asked for too often: our team already has the request. */
export class WorkerFormLimitError extends Data.TaggedError('WorkerFormLimitError')<{}> {}

/** Typed text stays on its own line of the email: it can never add a line
 * (a forged "Booking reference: …") or, were it ever put there, a header. */
export const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

// Each request emails our team, so a receipt takes a few a day and no more.
// Kept in memory (per API process): enough to stop a loop or a stuck button.
export const WORKER_FORM_MAX_REQUESTS = 3;
export const WORKER_FORM_WINDOW_MS = 24 * 60 * 60 * 1000;
const formRequests = new Map<string, Array<number>>();
/** For tests. */
export const resetWorkerFormRequests = () => formRequests.clear();
const recentFormRequests = (key: string, now: Date) => {
  const since = now.getTime() - WORKER_FORM_WINDOW_MS;
  for (const [id, times] of formRequests) {
    const kept = times.filter((time) => time > since);
    if (kept.length === 0) formRequests.delete(id);
    else formRequests.set(id, kept);
  }
  return formRequests.get(key) ?? [];
};

const mapRepoError = <A, E, R>(effect: Effect.Effect<A, E | SqlError, R>) =>
  effect.pipe(
    Effect.catchIf(
      (error): error is SqlError =>
        typeof error === 'object' && error !== null && '_tag' in error && error._tag === 'SqlError',
      (cause) => Effect.fail(new CareReceiptRepoError({ cause }))
    )
  );

const invalid = {
  code: 'INVALID_CARE_RECEIPT_INPUT',
  message: 'Check the receipt details and try again.'
} as const;
const validatePaymentId = validateInput(Schema.UUID, invalid);
const validatePdfInput = validateInput(
  Schema.Struct({
    locale: Schema.Literal('en', 'fr'),
    childName: Schema.optional(Schema.NullOr(Schema.Trim.pipe(Schema.maxLength(120))))
  }),
  invalid
);
const validateFormInput = validateInput(
  Schema.Struct({ program: Schema.Trim.pipe(Schema.nonEmptyString(), Schema.maxLength(200)) }),
  invalid
);

export const careReceiptProgram = (viewerUserId: string, paymentId: string, now: Date) =>
  Effect.gen(function* () {
    const result = yield* findCareReceipt(paymentId, viewerUserId, now).pipe((errors) =>
      mapRepoError(errors)
    );
    if (result.state === 'none') return yield* new CareReceiptNotFoundError();
    return result.state === 'ready'
      ? { state: 'ready' as const, receipt: { ...result.receipt, issuer: careReceiptIssuer } }
      : { state: 'pending' as const, reason: result.reason };
  });

const readyReceipt = (viewerUserId: string, paymentId: string, now: Date) =>
  Effect.gen(function* () {
    const result = yield* careReceiptProgram(viewerUserId, paymentId, now);
    if (result.state !== 'ready') {
      return yield* new CareReceiptNotReadyError({ reason: result.reason });
    }
    return result.receipt;
  });

export const careReceiptPdfProgram = (
  viewerUserId: string,
  paymentId: string,
  input: { locale: 'en' | 'fr'; childName?: string | null },
  now: Date
) =>
  Effect.gen(function* () {
    const receipt = yield* readyReceipt(viewerUserId, paymentId, now);
    return {
      fileName: `Poppynz-${receipt.number}.pdf`,
      bytes: careReceiptPdf(receipt, {
        locale: input.locale,
        childName: input.childName || null
      })
    };
  });

/** Emails the request to our forms inbox. A send that fails is reported, so
 * the family is never told a request went out when it did not. */
export const requestWorkerFormProgram = (
  viewer: { id: string; email: string },
  paymentId: string,
  program: string,
  now: Date
) =>
  Effect.gen(function* () {
    const receipt = yield* readyReceipt(viewer.id, paymentId, now);
    const key = `${viewer.id}:${paymentId}`;
    const recent = recentFormRequests(key, now);
    if (recent.length >= WORKER_FORM_MAX_REQUESTS) return yield* new WorkerFormLimitError();
    const mailer = yield* Mailer;
    yield* mailer
      .sendFormSubmission({
        // No typed text in the subject: the number comes from the payment id.
        subject: `Signed worker form requested: ${receipt.number}`,
        lines: [
          `Booking reference: ${receipt.bookingReference}`,
          `Receipt: ${receipt.number}`,
          `Family: ${oneLine(receipt.payerName)} (${oneLine(viewer.email)})`,
          `Helper: ${oneLine(receipt.helperName)}`,
          `Visit dates: ${receipt.lines.map((line) => line.date).join(', ')}`,
          `Funding program or form: ${oneLine(program)}`,
          '',
          'Reply to the family with the form, or ask them to send theirs, and have the helper sign it.'
        ]
      })
      .pipe(Effect.mapError((cause) => new WorkerFormSendError({ cause })));
    // Only a request that went out counts.
    formRequests.set(key, [...recent, now.getTime()]);
    return { requested: true as const, reference: receipt.number };
  });

const signedIn = (headers: Headers) =>
  Effect.gen(function* () {
    const authenticated = yield* authenticate(headers);
    const { user } = yield* requirePermissions(headers, { billing: ['read'] })(authenticated);
    return user;
  });

export const careReceiptRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const id = yield* validatePaymentId(c.req.param('id'));
    const user = yield* signedIn(headers);
    return yield* careReceiptProgram(user.id, id, new Date());
  });

export const careReceiptPdfRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const id = yield* validatePaymentId(c.req.param('id'));
    const input = yield* validatePdfInput(yield* parseJsonBody(c, invalid));
    const user = yield* signedIn(headers);
    return yield* careReceiptPdfProgram(user.id, id, input, new Date());
  });

export const workerFormRouteProgram = (c: HonoContext<HonoEnv>, headers: Headers) =>
  Effect.gen(function* () {
    const id = yield* validatePaymentId(c.req.param('id'));
    const input = yield* validateFormInput(yield* parseJsonBody(c, invalid));
    const user = yield* signedIn(headers);
    return yield* requestWorkerFormProgram(user, id, input.program, new Date());
  });

type CareReceiptError =
  | Effect.Effect.Error<ReturnType<typeof careReceiptRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof careReceiptPdfRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof workerFormRouteProgram>>;

const errorBody = <C extends string>(code: C, message: string) => ({ error: { code, message } });

const errorToResponse = (c: HonoContext<HonoEnv>, error: CareReceiptError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'CareReceiptNotFoundError':
      return c.json(errorBody('CARE_RECEIPT_NOT_FOUND', 'Receipt not found.'), 404);
    case 'CareReceiptNotReadyError':
      return c.json(
        errorBody('CARE_RECEIPT_NOT_READY', 'The receipt is ready once the visits are over and paid.'),
        409
      );
    case 'WorkerFormLimitError':
      return c.json(
        errorBody(
          'WORKER_FORM_LIMIT_REACHED',
          'You already asked for this form. Our team will email you.'
        ),
        429
      );
    case 'WorkerFormSendError':
      return c.json(errorBody('WORKER_FORM_SEND_FAILED', 'Your request could not be sent.'), 502);
    case 'CareReceiptRepoError':
      return c.json(errorBody('CARE_RECEIPT_UNAVAILABLE', 'Receipts are unavailable right now.'), 500);
    default:
      return handleNever(c, error);
  }
};

const failureResponse = (c: HonoContext<HonoEnv>, cause: Cause.Cause<CareReceiptError>) => {
  const failure = Cause.failureOption(cause);
  return Option.isSome(failure)
    ? errorToResponse(c, failure.value)
    : c.json(errorBody('INTERNAL_SERVER_ERROR', 'Unexpected server error.'), 500);
};

export async function careReceiptHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(careReceiptRouteProgram(c, c.req.raw.headers));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function careReceiptPdfHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(careReceiptPdfRouteProgram(c, c.req.raw.headers));
  return Exit.match(exit, {
    onSuccess: ({ bytes, fileName }) =>
      c.body(bytes as Uint8Array<ArrayBuffer>, 200, {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="${fileName}"`,
        'cache-control': 'private, no-store'
      }),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

export async function workerFormHandler(c: HonoContext<HonoEnv>) {
  const exit = await c
    .get('runtime')
    .runPromiseExit(workerFormRouteProgram(c, c.req.raw.headers));
  return Exit.match(exit, {
    onSuccess: (data) => c.json(data, 201),
    onFailure: (cause) => failureResponse(c, cause)
  });
}

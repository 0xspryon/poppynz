/**
 * "Gift Now, Pay When Booked" (Kay, 2026-12-11).
 *
 *   POST /gift-pledges                  public: a giver pledges an amount
 *   POST /gift-pledges/confirm/:token   the giver confirms their email; only
 *                                       then does anything reach the recipient
 *   GET  /gift-pledges/:token           the recipient's certificate
 *   POST /gift-pledges/:token/needs     their area and what would help
 *   GET  /admin/gift-pledges            admins (`giftPledge: list`)
 *   POST /admin/gift-pledges/:id/status admins (`giftPledge: manage`)
 *
 * A pledge is a promise: no money is taken, held or owed, so nothing here
 * touches billing. The giver never sees what the recipient answers, and the
 * recipient never sees the giver's email. The worker sends the certificates.
 * The giver's message is shown on the certificate page only: no email carries
 * it, or anyone could have us send their words to any address.
 *
 * The form is limited per giver email and site-wide (lib/public-form-limits).
 * A closed pledge and an expired link answer 410.
 */
import type { SqlError } from '@effect/sql/SqlError';
import { GiftPledgeRepo, type GiftPledge } from '@repo/db';
import { giftPledgeStatuses } from '@repo/db/schema';
import { programRules } from '@repo/env';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import { Mailer, sendMailBestEffort } from '@/api/lib/mailer';
import { publicFormLimits, retryAfterSeconds } from '@/api/lib/public-form-limits';
import {
  parseJsonBody,
  requestValidationErrorToResponse,
  validateInput
} from '@/api/lib/schema-validator';
import { resolveUiOrigin } from '@/api/lib/ui-origin';

export class GiftPledgeRepoError extends Data.TaggedError('GiftPledgeRepoError')<{
  cause: SqlError;
}> {}
export class GiftPledgeNotFoundError extends Data.TaggedError('GiftPledgeNotFoundError')<{}> {}
/** The pledge was closed, or its link is too old to use. */
export class GiftPledgeClosedError extends Data.TaggedError('GiftPledgeClosedError')<{}> {}
/** Too many gifts from this email or across the site. */
export class GiftPledgeRateLimitedError extends Data.TaggedError('GiftPledgeRateLimitedError')<{
  retryAfterSeconds: number;
}> {}
export class GiftConfirmationMailError extends Data.TaggedError('GiftConfirmationMailError')<{
  cause: unknown;
}> {}

const DAY_MS = 24 * 60 * 60 * 1000;
/** How far ahead a certificate can be dated. */
const MAX_AHEAD_MS = 365 * DAY_MS;
/** A giver who has not confirmed by then has to start again. */
export const CONFIRM_LINK_DAYS = 30;
/** The recipient's link works this long after the certificate was sent (or,
 * until it is sent, after the giver confirmed). */
export const CERTIFICATE_LINK_DAYS = 365;

const OCCASIONS = [
  'just_because',
  'new_baby',
  'baby_shower',
  'birthday',
  'holidays',
  'mothers_day',
  'thank_you'
] as const;
const DESIGNS = ['sky', 'magenta', 'sunshine'] as const;
const NEEDS = [
  'childcare',
  'respite',
  'housekeeping',
  'meals',
  'elder_care',
  'errands',
  'other'
] as const;

const mapRepoError = <A, R>(effect: Effect.Effect<A, SqlError, R>) =>
  effect.pipe(Effect.mapError((cause) => new GiftPledgeRepoError({ cause })));

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (max: number) => Schema.Trim.pipe(Schema.maxLength(max));
/** Names go into emails: no addresses, links or line breaks. */
const personName = text(60).pipe(
  Schema.minLength(1),
  Schema.pattern(/^[^\r\n<>@/\\]+$/),
  Schema.filter((value) => !/www\.|\w\.(com|ca|net|org|io|co)\b/i.test(value))
);

export const giftValidationError = {
  code: 'INVALID_GIFT_PLEDGE',
  message: 'Please check the highlighted fields.'
} as const;

const torontoDay = (at: Date) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Toronto',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(at);
/** Today where the day starts last (UTC-12). A visitor west of Toronto may
 * still be on yesterday's date, and "today" is theirs. A day already past in
 * Toronto is sent at the worker's next run. */
const earliestToday = (at: Date) =>
  new Date(at.getTime() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);

const giftSchema = Schema.Struct({
  giverName: personName,
  giverEmail: text(254).pipe(Schema.pattern(EMAIL)),
  recipientName: personName,
  recipientEmail: text(254).pipe(Schema.pattern(EMAIL)),
  /** Whole dollars, $25 to $1,000. */
  amountCents: Schema.Int.pipe(Schema.between(2500, 100_000), Schema.multipleOf(100)),
  occasion: Schema.Literal(...OCCASIONS),
  design: Schema.Literal(...DESIGNS),
  message: Schema.optional(Schema.NullOr(text(500))),
  deliverOn: Schema.optional(
    Schema.NullOr(Schema.String.pipe(Schema.pattern(/^\d{4}-\d{2}-\d{2}$/)))
  ),
  language: Schema.optional(Schema.Literal('en', 'fr')),
  // Honeypot: hidden from people, so only bots fill it.
  website: Schema.optional(Schema.String)
});

const validateGift = (now: Date) =>
  validateInput(
    giftSchema.pipe(
      Schema.filter((input) => {
        if (!input.deliverOn) return undefined;
        const at = new Date(`${input.deliverOn}T12:00:00Z`);
        const real = !Number.isNaN(at.getTime()) && at.toISOString().startsWith(input.deliverOn);
        const last = torontoDay(new Date(now.getTime() + MAX_AHEAD_MS));
        return real && input.deliverOn >= earliestToday(now) && input.deliverOn <= last
          ? undefined
          : { path: ['deliverOn'], message: 'Choose a day from today to a year from now.' };
      })
    ),
    giftValidationError
  );

export const createGiftProgram = (body: unknown, now: Date, uiOrigin: string) =>
  Effect.gen(function* () {
    const input = yield* validateGift(now)(body);
    if (input.website) return { created: true as const };
    const repo = yield* GiftPledgeRepo;
    const { giftPledgeCap } = yield* programRules;
    const language = input.language ?? 'en';
    const { limited, gift } = yield* repo
      .create(
        {
          giverToken: crypto.randomUUID(),
          recipientToken: crypto.randomUUID(),
          giverName: input.giverName,
          giverEmail: input.giverEmail.toLowerCase(),
          recipientName: input.recipientName,
          recipientEmail: input.recipientEmail.toLowerCase(),
          amountCents: input.amountCents,
          occasion: input.occasion,
          design: input.design,
          message: input.message || null,
          deliverOn: input.deliverOn ?? null,
          language
        },
        now,
        publicFormLimits(now, giftPledgeCap)
      )
      .pipe((errors) => mapRepoError(errors));
    if (limited !== null) {
      return yield* Effect.fail(
        new GiftPledgeRateLimitedError({ retryAfterSeconds: retryAfterSeconds(limited) })
      );
    }
    const mailer = yield* Mailer;
    // Without this email the gift can never be sent, so a failure is said.
    yield* mailer
      .sendGiftConfirm({
        email: gift.giverEmail,
        giverName: gift.giverName,
        recipientName: gift.recipientName,
        amountCents: gift.amountCents,
        deliverOn: gift.deliverOn,
        link: `${uiOrigin}/gift/confirm/${gift.giverToken}`,
        locale: language
      })
      .pipe(Effect.mapError((cause) => new GiftConfirmationMailError({ cause })));
    return { created: true as const };
  });

const requireId = (value: string) =>
  Schema.is(Schema.UUID)(value)
    ? Effect.succeed(value)
    : Effect.fail(new GiftPledgeNotFoundError());

const orNotFound = (gift: GiftPledge | null) =>
  gift === null ? Effect.fail(new GiftPledgeNotFoundError()) : Effect.succeed(gift);

const olderThan = (at: Date, days: number, now: Date) =>
  now.getTime() - at.getTime() > days * DAY_MS;

/** Closed by an admin, or the recipient's link has run out. */
const certificateClosed = (gift: GiftPledge, now: Date) => {
  const since = gift.deliveredAt ?? gift.confirmedAt;
  return (
    gift.status === 'closed' || (since !== null && olderThan(since, CERTIFICATE_LINK_DAYS, now))
  );
};

const orClosed = (now: Date) => (gift: GiftPledge) =>
  certificateClosed(gift, now) ? Effect.fail(new GiftPledgeClosedError()) : Effect.succeed(gift);

export const confirmGiftProgram = (token: string, now: Date) =>
  Effect.gen(function* () {
    const giverToken = yield* requireId(token);
    const repo = yield* GiftPledgeRepo;
    const pending = yield* repo
      .findForGiver(giverToken)
      .pipe((errors) => mapRepoError(errors), Effect.flatMap(orNotFound));
    // A link already used keeps answering (confirming again changes nothing);
    // one never used runs out.
    const expired =
      pending.confirmedAt === null && olderThan(pending.createdAt, CONFIRM_LINK_DAYS, now);
    if (pending.status === 'closed' || expired) {
      return yield* Effect.fail(new GiftPledgeClosedError());
    }
    const gift = yield* repo
      .confirm(giverToken, now)
      .pipe((errors) => mapRepoError(errors), Effect.flatMap(orNotFound));
    return { recipientName: gift.recipientName, deliverOn: gift.deliverOn };
  });

/** What the certificate shows. Never the giver's email. */
const toCertificate = (gift: GiftPledge) => ({
  giverName: gift.giverName,
  recipientName: gift.recipientName,
  amountCents: gift.amountCents,
  occasion: gift.occasion as (typeof OCCASIONS)[number],
  design: gift.design as (typeof DESIGNS)[number],
  message: gift.message,
  needsShared: gift.needsSharedAt !== null
});

export const getGiftProgram = (token: string, now: Date) =>
  Effect.gen(function* () {
    const recipientToken = yield* requireId(token);
    const repo = yield* GiftPledgeRepo;
    const gift = yield* repo
      .findForRecipient(recipientToken)
      .pipe(
        (errors) => mapRepoError(errors),
        Effect.flatMap(orNotFound),
        Effect.flatMap(orClosed(now))
      );
    return toCertificate(gift);
  });

const validateNeeds = validateInput(
  Schema.Struct({
    postalCode: text(10).pipe(Schema.pattern(/^[A-Za-z]\d[A-Za-z](\s?\d[A-Za-z]\d)?$/)),
    needs: Schema.Array(Schema.Literal(...NEEDS)).pipe(Schema.minItems(1), Schema.maxItems(7)),
    note: Schema.optional(Schema.NullOr(text(500)))
  }),
  giftValidationError
);

export const shareNeedsProgram = (token: string, body: unknown, now: Date) =>
  Effect.gen(function* () {
    const recipientToken = yield* requireId(token);
    const input = yield* validateNeeds(body);
    const repo = yield* GiftPledgeRepo;
    const current = yield* repo
      .findForRecipient(recipientToken)
      .pipe(
        (errors) => mapRepoError(errors),
        Effect.flatMap(orNotFound),
        Effect.flatMap(orClosed(now))
      );
    // Needs are shared once. Sending again is answered like the first time,
    // but nothing is saved and the team is not emailed again.
    const alreadyShared = { ...toCertificate(current), needsShared: true };
    if (current.needsSharedAt !== null) return alreadyShared;
    const gift = yield* repo
      .shareNeeds(
        recipientToken,
        {
          postalCode: input.postalCode.toUpperCase(),
          needs: [...new Set(input.needs)],
          needsNote: input.note || null
        },
        now
      )
      .pipe((errors) => mapRepoError(errors));
    // Another request shared them in the meantime.
    if (gift === null) return alreadyShared;
    // The team hears about it. Best effort: the answer is already saved.
    const mailer = yield* Mailer;
    yield* sendMailBestEffort(
      'gift pledge needs',
      mailer.sendFormSubmission({
        subject: `Gift pledge: help wanted in ${gift.postalCode}`,
        lines: [
          `For: ${gift.recipientName} (${gift.recipientEmail})`,
          `From: ${gift.giverName} (${gift.giverEmail})`,
          `Pledged: $${gift.amountCents / 100}`,
          `Postal code: ${gift.postalCode}`,
          `Needs: ${(gift.needs ?? []).join(', ')}`,
          ...(gift.needsNote ? [`Note: ${gift.needsNote}`] : [])
        ]
      })
    );
    return toCertificate(gift);
  });

export const listGiftsProgram = (headers: Headers) =>
  Effect.gen(function* () {
    yield* Effect.flatMap(
      authenticate(headers),
      requirePermissions(headers, { giftPledge: ['list'] })
    );
    const repo = yield* GiftPledgeRepo;
    const gifts = yield* repo.listConfirmed().pipe((errors) => mapRepoError(errors));
    // The links are credentials for the giver and recipient: never listed.
    return {
      gifts: gifts.map(({ giverToken: _giver, recipientToken: _recipient, ...gift }) => gift)
    };
  });

const validateStatus = validateInput(
  Schema.Struct({ status: Schema.Literal(...giftPledgeStatuses) }),
  giftValidationError
);

export const setGiftStatusProgram = (headers: Headers, id: string, body: unknown, now: Date) =>
  Effect.gen(function* () {
    yield* Effect.flatMap(
      authenticate(headers),
      requirePermissions(headers, { giftPledge: ['manage'] })
    );
    const giftId = yield* requireId(id);
    const { status } = yield* validateStatus(body);
    const repo = yield* GiftPledgeRepo;
    const gift = yield* repo
      .setStatus(giftId, status, now)
      .pipe((errors) => mapRepoError(errors), Effect.flatMap(orNotFound));
    return { id: gift.id, status: gift.status };
  });

const createRouteProgram = (c: HonoContext<HonoEnv>, now: Date) =>
  parseJsonBody(c, giftValidationError).pipe(
    Effect.flatMap((body) => createGiftProgram(body, now, resolveUiOrigin(c.req.raw.headers)))
  );
const needsRouteProgram = (c: HonoContext<HonoEnv>, token: string, now: Date) =>
  parseJsonBody(c, giftValidationError).pipe(
    Effect.flatMap((body) => shareNeedsProgram(token, body, now))
  );
const statusRouteProgram = (c: HonoContext<HonoEnv>, id: string, now: Date) =>
  parseJsonBody(c, giftValidationError).pipe(
    Effect.flatMap((body) => setGiftStatusProgram(c.req.raw.headers, id, body, now))
  );

type PublicRouteError =
  | Effect.Effect.Error<ReturnType<typeof createRouteProgram>>
  | Effect.Effect.Error<ReturnType<typeof confirmGiftProgram>>
  | Effect.Effect.Error<ReturnType<typeof getGiftProgram>>
  | Effect.Effect.Error<ReturnType<typeof needsRouteProgram>>;
type AdminRouteError =
  | Effect.Effect.Error<ReturnType<typeof listGiftsProgram>>
  | Effect.Effect.Error<ReturnType<typeof statusRouteProgram>>;

const internalError = (c: HonoContext<HonoEnv>) =>
  c.json(
    { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
    500
  );
const notFound = (c: HonoContext<HonoEnv>) =>
  c.json(
    { error: { code: 'GIFT_PLEDGE_NOT_FOUND' as const, message: 'We could not find that gift.' } },
    404
  );
const unavailable = (c: HonoContext<HonoEnv>) =>
  c.json(
    {
      error: {
        code: 'GIFT_PLEDGES_UNAVAILABLE' as const,
        message: 'Gifts are unavailable right now. Please try again later.'
      }
    },
    500
  );

const publicErrorToResponse = (c: HonoContext<HonoEnv>, error: PublicRouteError) => {
  switch (error._tag) {
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'GiftPledgeNotFoundError':
      return notFound(c);
    case 'GiftPledgeRepoError':
      return unavailable(c);
    case 'GiftConfirmationMailError':
      return c.json(
        {
          error: {
            code: 'GIFT_CONFIRMATION_NOT_SENT' as const,
            message: 'We could not email you to confirm the gift. Please try again.'
          }
        },
        502
      );
    case 'GiftPledgeClosedError':
      return c.json(
        {
          error: {
            code: 'GIFT_PLEDGE_CLOSED' as const,
            message: 'This gift is no longer available.'
          }
        },
        410
      );
    case 'GiftPledgeRateLimitedError':
      return c.json(
        {
          error: {
            code: 'GIFT_PLEDGES_BUSY' as const,
            message:
              'Lots of gifts are being sent right now. Please try again in a couple of minutes.'
          }
        },
        429,
        { 'Retry-After': String(error.retryAfterSeconds) }
      );
    default:
      return handleNever(c, error);
  }
};

const adminErrorToResponse = (c: HonoContext<HonoEnv>, error: AdminRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'GiftPledgeNotFoundError':
      return notFound(c);
    case 'GiftPledgeRepoError':
      return unavailable(c);
    default:
      return handleNever(c, error);
  }
};

const publicFailure = (c: HonoContext<HonoEnv>, cause: Cause.Cause<PublicRouteError>) => {
  const failure = Cause.failureOption(cause);
  return Option.isSome(failure) ? publicErrorToResponse(c, failure.value) : internalError(c);
};
const adminFailure = (c: HonoContext<HonoEnv>, cause: Cause.Cause<AdminRouteError>) => {
  const failure = Cause.failureOption(cause);
  return Option.isSome(failure) ? adminErrorToResponse(c, failure.value) : internalError(c);
};

export async function createGiftHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(createRouteProgram(c, new Date()));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value, 201),
    onFailure: (cause) => publicFailure(c, cause)
  });
}

export async function confirmGiftHandler(c: HonoContext<HonoEnv>, token: string) {
  const exit = await c.get('runtime').runPromiseExit(confirmGiftProgram(token, new Date()));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => publicFailure(c, cause)
  });
}

export async function getGiftHandler(c: HonoContext<HonoEnv>, token: string) {
  const exit = await c.get('runtime').runPromiseExit(getGiftProgram(token, new Date()));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => publicFailure(c, cause)
  });
}

export async function shareNeedsHandler(c: HonoContext<HonoEnv>, token: string) {
  const exit = await c.get('runtime').runPromiseExit(needsRouteProgram(c, token, new Date()));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => publicFailure(c, cause)
  });
}

export async function listGiftsHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(listGiftsProgram(c.req.raw.headers));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => adminFailure(c, cause)
  });
}

export async function setGiftStatusHandler(c: HonoContext<HonoEnv>, id: string) {
  const exit = await c.get('runtime').runPromiseExit(statusRouteProgram(c, id, new Date()));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value),
    onFailure: (cause) => adminFailure(c, cause)
  });
}

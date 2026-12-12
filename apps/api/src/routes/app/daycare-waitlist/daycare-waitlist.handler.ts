/**
 * Daycare waitlist (Kay, 2026-12-10). Daycare matching is not built yet, so
 * the landing page collects interest instead:
 *
 *   POST /daycare-waitlist              public: a family looking for a spot,
 *                                       or a daycare with openings
 *   GET  /admin/daycare-waitlist        admins (`daycareWaitlist: list`):
 *                                       every live sign-up, as JSON, or as a
 *                                       spreadsheet with ?format=csv
 *
 * The public route needs no account, so nobody has proved the email is
 * theirs. The first sign-up for a role and email therefore stands: a later
 * one with the same email is answered the same way but changes nothing (it
 * cannot overwrite someone's details or consent) and is not sent to the team
 * again. Someone who wants their sign-up changed writes to support.
 *
 * The form is limited per email and site-wide (lib/public-form-limits). A
 * filled honeypot field (`website`, hidden from people) is accepted and
 * dropped, so bots get no signal.
 */
import type { SqlError } from '@effect/sql/SqlError';
import { DaycareWaitlistRepo, type DaycareWaitlistEntry, type DaycareWaitlistInput } from '@repo/db';
import { programRules } from '@repo/env';
import { Cause, Data, Effect, Exit, Option, Schema } from 'effect';
import type { HonoContext, HonoEnv } from '@/api/app-env';
import { FormsSheet } from '@/api/lib/forms-sheet';
import { Mailer, sendMailBestEffort } from '@/api/lib/mailer';
import { publicFormLimits, retryAfterSeconds } from '@/api/lib/public-form-limits';
import {
  authErrorToResponse,
  authenticate,
  handleNever,
  requirePermissions
} from '@/api/lib/effect-auth';
import {
  parseJsonBody,
  requestValidationErrorToResponse,
  validateInput
} from '@/api/lib/schema-validator';

export class DaycareWaitlistRepoError extends Data.TaggedError('DaycareWaitlistRepoError')<{
  cause: SqlError;
}> {}

/** Too many sign-ups from this email or across the site. */
export class DaycareWaitlistRateLimitedError extends Data.TaggedError(
  'DaycareWaitlistRateLimitedError'
)<{ retryAfterSeconds: number }> {}

const mapRepoError = <A, R>(effect: Effect.Effect<A, SqlError, R>) =>
  effect.pipe(Effect.mapError((cause) => new DaycareWaitlistRepoError({ cause })));

const text = (max: number) => Schema.Trim.pipe(Schema.maxLength(max));
const optionalText = (max: number) => Schema.optional(Schema.NullOr(text(max)));
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const POSTAL = /^[A-Za-z0-9][A-Za-z0-9 -]{1,8}[A-Za-z0-9]$/;

export const signUpValidationError = {
  code: 'INVALID_DAYCARE_WAITLIST_SIGNUP',
  message: 'Please check the highlighted fields.'
} as const;

export const signUpSchema = Schema.Struct({
  kind: Schema.Literal('family', 'daycare'),
  name: text(120).pipe(Schema.minLength(1)),
  email: text(254).pipe(Schema.pattern(EMAIL)),
  phone: optionalText(40),
  postalCode: text(10).pipe(Schema.pattern(POSTAL)),
  children: Schema.optional(Schema.NullOr(Schema.Int.pipe(Schema.between(1, 10)))),
  childAges: optionalText(200),
  startWhen: optionalText(100),
  daycareName: optionalText(160),
  spots: Schema.optional(Schema.NullOr(Schema.Int.pipe(Schema.between(0, 500)))),
  agesAccepted: optionalText(200),
  notes: optionalText(1000),
  language: Schema.optional(Schema.Literal('en', 'fr')),
  // The person ticked "Poppynz may contact me about daycare openings".
  consent: Schema.Literal(true),
  // Honeypot: hidden from people, so only bots fill it.
  website: Schema.optional(Schema.String)
}).pipe(
  Schema.filter((input) =>
    input.kind === 'daycare' && !input.daycareName
      ? { path: ['daycareName'], message: 'The daycare name is required.' }
      : undefined
  )
);
const validateSignUp = validateInput(signUpSchema, signUpValidationError);

type SignUp = Schema.Schema.Type<typeof signUpSchema>;

const blankToNull = (value: string | null | undefined) => (value ? value : null);

/** What is stored: normalised, and only the fields that belong to the role. */
export const toWaitlistInput = (input: SignUp): DaycareWaitlistInput => {
  const family = input.kind === 'family';
  return {
    kind: input.kind,
    name: input.name,
    email: input.email.toLowerCase(),
    phone: blankToNull(input.phone),
    postalCode: input.postalCode.toUpperCase(),
    children: family ? (input.children ?? null) : null,
    childAges: family ? blankToNull(input.childAges) : null,
    startWhen: family ? blankToNull(input.startWhen) : null,
    daycareName: family ? null : blankToNull(input.daycareName),
    spots: family ? null : (input.spots ?? null),
    agesAccepted: family ? null : blankToNull(input.agesAccepted),
    notes: blankToNull(input.notes),
    language: input.language ?? 'en'
  };
};

/** Every answer, labelled, in the order the Sheet's columns and the email use. */
const waitlistAnswers = (entry: DaycareWaitlistInput): Array<[string, string | number | null]> => {
  const who = entry.kind === 'daycare' ? 'Daycare' : 'Family';
  return [
    ['Type', who],
    ['Daycare name', entry.daycareName],
    ['Name', entry.name],
    ['Email', entry.email],
    ['Phone', entry.phone],
    ['Postal code', entry.postalCode],
    ['Children', entry.children],
    ['Ages', entry.childAges],
    ['Needs a spot', entry.startWhen],
    ['Open spots', entry.spots],
    ['Ages accepted', entry.agesAccepted],
    ['Notes', entry.notes],
    ['Language', entry.language === 'fr' ? 'French' : 'English']
  ];
};

/** The Google Sheet row: every column, blanks included, with the time first. */
export const waitlistSheetRow = (entry: DaycareWaitlistInput, now: Date) => ({
  sheet: 'Daycare waitlist',
  values: [['Signed up (UTC)', now.toISOString().replace('T', ' ').slice(0, 16)] as const, ...waitlistAnswers(entry)]
});

/** The forms-inbox copy of a sign-up: one line per answer given. */
export const waitlistMail = (entry: DaycareWaitlistInput) => {
  const who = entry.kind === 'daycare' ? 'Daycare' : 'Family';
  const answers = waitlistAnswers(entry);
  return {
    subject: `Daycare waitlist: ${who.toLowerCase()} in ${entry.postalCode}`,
    lines: answers
      .filter(([, value]) => value !== null && value !== '')
      .map(([label, value]) => `${label}: ${value}`)
  };
};

/** Validates and stores one sign-up, then copies it to the forms inbox. */
export const signUpProgram = (body: unknown, now: Date) =>
  Effect.gen(function* () {
    const input = yield* validateSignUp(body);
    if (input.website) return { joined: true as const };
    const repo = yield* DaycareWaitlistRepo;
    const { daycareWaitlistCap } = yield* programRules;
    const entry = toWaitlistInput(input);
    const { limited, added } = yield* repo
      .add(entry, now, publicFormLimits(now, daycareWaitlistCap))
      .pipe((errors) => mapRepoError(errors));
    if (limited !== null) {
      return yield* Effect.fail(
        new DaycareWaitlistRateLimitedError({ retryAfterSeconds: retryAfterSeconds(limited) })
      );
    }
    // Already on the list: the first sign-up stands and the team has it.
    if (!added) return { joined: true as const };
    // A copy goes to the forms inbox. Best effort: the sign-up is already saved.
    const mailer = yield* Mailer;
    yield* sendMailBestEffort('daycare waitlist', mailer.sendFormSubmission(waitlistMail(entry)));
    // And a row in the Google Sheet, also best effort.
    const sheet = yield* FormsSheet;
    yield* sheet
      .append(waitlistSheetRow(entry, now))
      .pipe(Effect.catchAll((error) => Effect.logWarning('daycare waitlist sheet row failed', error)));
    return { joined: true as const };
  });

export const signUpRouteProgram = (c: HonoContext<HonoEnv>, now: Date) =>
  parseJsonBody(c, signUpValidationError).pipe(Effect.flatMap((body) => signUpProgram(body, now)));

type SignUpRouteError = Effect.Effect.Error<ReturnType<typeof signUpRouteProgram>>;

const repoErrorResponse = (c: HonoContext<HonoEnv>) =>
  c.json(
    {
      error: {
        code: 'DAYCARE_WAITLIST_UNAVAILABLE' as const,
        message: 'The waitlist is unavailable right now. Please try again later.'
      }
    },
    500
  );

const internalError = (c: HonoContext<HonoEnv>) =>
  c.json(
    { error: { code: 'INTERNAL_SERVER_ERROR' as const, message: 'Unexpected server error.' } },
    500
  );

const signUpErrorToResponse = (c: HonoContext<HonoEnv>, error: SignUpRouteError) => {
  switch (error._tag) {
    case 'RequestValidationError':
      return requestValidationErrorToResponse(c, error);
    case 'DaycareWaitlistRepoError':
      return repoErrorResponse(c);
    case 'DaycareWaitlistRateLimitedError':
      return c.json(
        {
          error: {
            code: 'DAYCARE_WAITLIST_BUSY' as const,
            message:
              'Lots of people are signing up right now. Please try again in a couple of minutes.'
          }
        },
        429,
        { 'Retry-After': String(error.retryAfterSeconds) }
      );
    default:
      return handleNever(c, error);
  }
};

export async function signUpHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(signUpRouteProgram(c, new Date()));
  return Exit.match(exit, {
    onSuccess: (value) => c.json(value, 201),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      return Option.isSome(failure) ? signUpErrorToResponse(c, failure.value) : internalError(c);
    }
  });
}

/** Admins: every live sign-up, newest first. */
export const listProgram = (headers: Headers) =>
  Effect.gen(function* () {
    yield* Effect.flatMap(
      authenticate(headers),
      requirePermissions(headers, { daycareWaitlist: ['list'] })
    );
    const repo = yield* DaycareWaitlistRepo;
    return yield* repo.listLive().pipe((errors) => mapRepoError(errors));
  });

type ListRouteError = Effect.Effect.Error<ReturnType<typeof listProgram>>;

const CSV_COLUMNS: Array<[string, (entry: DaycareWaitlistEntry) => unknown]> = [
  ['Signed up', (e) => e.createdAt.toISOString()],
  ['Updated', (e) => e.updatedAt.toISOString()],
  ['Type', (e) => e.kind],
  ['Name', (e) => e.name],
  ['Email', (e) => e.email],
  ['Phone', (e) => e.phone],
  ['Postal code', (e) => e.postalCode],
  ['Children', (e) => e.children],
  ['Child ages', (e) => e.childAges],
  ['Needed from', (e) => e.startWhen],
  ['Daycare name', (e) => e.daycareName],
  ['Open spots', (e) => e.spots],
  ['Ages accepted', (e) => e.agesAccepted],
  ['Notes', (e) => e.notes],
  ['Language', (e) => e.language]
];

const csvCell = (value: unknown) => {
  if (value === null || value === undefined) return '';
  let cell = String(value);
  // A leading = + - @ would run as a formula when the file is opened in a spreadsheet.
  if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`;
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
};

export const toCsv = (entries: ReadonlyArray<DaycareWaitlistEntry>) =>
  [
    CSV_COLUMNS.map(([heading]) => heading).join(','),
    ...entries.map((entry) => CSV_COLUMNS.map(([, read]) => csvCell(read(entry))).join(','))
  ].join('\r\n');

const listErrorToResponse = (c: HonoContext<HonoEnv>, error: ListRouteError) => {
  switch (error._tag) {
    case 'UnauthorizedError':
    case 'ForbiddenError':
    case 'AuthProviderError':
    case 'AuthEntityLookupError':
      return authErrorToResponse(c, error);
    case 'DaycareWaitlistRepoError':
      return repoErrorResponse(c);
    default:
      return handleNever(c, error);
  }
};

export async function listHandler(c: HonoContext<HonoEnv>) {
  const exit = await c.get('runtime').runPromiseExit(listProgram(c.req.raw.headers));
  return Exit.match(exit, {
    onSuccess: (entries) =>
      c.req.query('format') === 'csv'
        ? c.body(`﻿${toCsv(entries)}`, 200, {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="daycare-waitlist.csv"',
            'Cache-Control': 'no-store'
          })
        : c.json({ entries }),
    onFailure: (cause) => {
      const failure = Cause.failureOption(cause);
      return Option.isSome(failure) ? listErrorToResponse(c, failure.value) : internalError(c);
    }
  });
}

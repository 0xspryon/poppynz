import { SqlError } from '@effect/sql/SqlError';
import {
  makeDaycareWaitlistRepoTest,
  makeSessionRepoTest,
  makeUserRepoTest,
  type DaycareWaitlistEntry,
  type DaycareWaitlistInput,
  type Session,
  type User
} from '@repo/db';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import { FormsSheetError, makeFormsSheetTest, type FormsSheetRow } from '@/api/lib/forms-sheet';
import { MailerError, makeMailerTest, type FormSubmissionMail } from '@/api/lib/mailer';
import { landingOriginFor } from './daycare-waitlist';
import {
  listProgram,
  signUpProgram,
  toCsv,
  WAITLIST_CAP,
  WAITLIST_WINDOW_MS
} from './daycare-waitlist.handler';

const NOW = new Date('2026-12-10T15:00:00Z');

const family = {
  kind: 'family',
  name: '  Priya Tester ',
  email: 'Priya@Example.COM',
  phone: '',
  postalCode: 'l5b 1m4',
  children: 2,
  childAges: '18 months, 3 years',
  startWhen: 'September 2027',
  daycareName: 'ignored for families',
  spots: 4,
  consent: true,
  language: 'fr'
};

const daycare = {
  kind: 'daycare',
  name: 'Ana Lopes',
  email: 'ana@maplelane.test',
  postalCode: 'L5B 2C3',
  daycareName: 'Maple Lane Home Daycare',
  spots: 2,
  agesAccepted: '18 months to 4 years',
  children: 3,
  consent: true
};

const failureTag = <A, E extends { _tag: string }>(exit: Exit.Exit<A, E>) =>
  Exit.isFailure(exit) ? Option.getOrUndefined(Cause.failureOption(exit.cause))?._tag : undefined;

const signUp = (
  body: unknown,
  upsert = Effect.void as Effect.Effect<void, SqlError>,
  mailFails = false,
  recent = 0
) => {
  const stored: Array<DaycareWaitlistInput> = [];
  const mailed: Array<FormSubmissionMail> = [];
  const windows: Array<Date> = [];
  const rows: Array<FormsSheetRow> = [];
  const result = Effect.runPromiseExit(
    signUpProgram(body, NOW).pipe(
      Effect.provide(
        Layer.mergeAll(
          makeDaycareWaitlistRepoTest({
            upsert: (input) => {
              stored.push(input);
              return upsert;
            },
            countSince: (since) => {
              windows.push(since);
              return Effect.succeed(recent);
            }
          }),
          makeMailerTest({
            sendFormSubmission: (mail) => {
              mailed.push(mail);
              return mailFails ? Effect.fail(new MailerError({ cause: 'down' })) : Effect.void;
            }
          }),
          makeFormsSheetTest({
            append: (row) => {
              rows.push(row);
              return mailFails ? Effect.fail(new FormsSheetError({ cause: 'down' })) : Effect.void;
            }
          })
        )
      )
    )
  );
  return { result, stored, mailed, windows, rows };
};

describe('signUpProgram', () => {
  it('stores a family sign-up, normalised and without daycare fields', async () => {
    const { result, stored } = signUp(family);
    expect(Exit.isSuccess(await result)).toBe(true);
    expect(stored).toEqual([
      {
        kind: 'family',
        name: 'Priya Tester',
        email: 'priya@example.com',
        phone: null,
        postalCode: 'L5B 1M4',
        children: 2,
        childAges: '18 months, 3 years',
        startWhen: 'September 2027',
        daycareName: null,
        spots: null,
        agesAccepted: null,
        notes: null,
        language: 'fr'
      }
    ]);
  });

  it('copies the sign-up to the forms inbox, answers only', async () => {
    const { result, mailed } = signUp(daycare);
    expect(Exit.isSuccess(await result)).toBe(true);
    expect(mailed).toEqual([
      {
        subject: 'Daycare waitlist: daycare in L5B 2C3',
        lines: [
          'Type: Daycare',
          'Daycare name: Maple Lane Home Daycare',
          'Name: Ana Lopes',
          'Email: ana@maplelane.test',
          'Postal code: L5B 2C3',
          'Open spots: 2',
          'Ages accepted: 18 months to 4 years',
          'Language: English'
        ]
      }
    ]);
  });

  it('adds a Sheet row with every column, blanks included', async () => {
    const { result, rows } = signUp(daycare);
    expect(Exit.isSuccess(await result)).toBe(true);
    expect(rows).toHaveLength(1);
    expect(rows[0].sheet).toBe('Daycare waitlist');
    expect(rows[0].values.map(([column]) => column)).toEqual([
      'Signed up (UTC)', 'Type', 'Daycare name', 'Name', 'Email', 'Phone', 'Postal code',
      'Children', 'Ages', 'Needs a spot', 'Open spots', 'Ages accepted', 'Notes', 'Language'
    ]);
    expect(rows[0].values[0][1]).toBe('2026-12-10 15:00');
    expect(rows[0].values.find(([column]) => column === 'Phone')?.[1]).toBeNull();
  });

  it('still saves the sign-up when the email and the Sheet fail', async () => {
    const { result, stored } = signUp(family, Effect.void, true);
    expect(Exit.isSuccess(await result)).toBe(true);
    expect(stored).toHaveLength(1);
  });

  it('stores a daycare sign-up without family fields', async () => {
    const { result, stored } = signUp(daycare);
    expect(Exit.isSuccess(await result)).toBe(true);
    expect(stored[0]).toMatchObject({
      kind: 'daycare',
      daycareName: 'Maple Lane Home Daycare',
      spots: 2,
      agesAccepted: '18 months to 4 years',
      children: null,
      language: 'en'
    });
  });

  it('refuses a daycare with no daycare name', async () => {
    const { result, stored } = signUp({ ...daycare, daycareName: '' });
    expect(failureTag(await result)).toBe('RequestValidationError');
    expect(stored).toEqual([]);
  });

  it('refuses a sign-up without consent, or with a bad email or postal code', async () => {
    for (const body of [
      { ...family, consent: false },
      { ...family, email: 'not-an-email' },
      { ...family, postalCode: '!' },
      { ...family, kind: 'agency' },
      { ...family, name: '   ' }
    ]) {
      const { result, stored } = signUp(body);
      expect(failureTag(await result)).toBe('RequestValidationError');
      expect(stored).toEqual([]);
    }
  });

  it('accepts but drops a bot that filled the honeypot', async () => {
    const { result, stored, mailed } = signUp({ ...family, website: 'http://spam.test' });
    expect(Exit.isSuccess(await result)).toBe(true);
    expect(stored).toEqual([]);
    expect(mailed).toEqual([]);
  });

  it('refuses sign-ups once the site-wide cap is reached, without saving or mailing', async () => {
    const { result, stored, mailed, windows } = signUp(family, Effect.void, false, WAITLIST_CAP);
    expect(failureTag(await result)).toBe('DaycareWaitlistBusyError');
    expect(stored).toEqual([]);
    expect(mailed).toEqual([]);
    expect(windows).toEqual([new Date(NOW.getTime() - WAITLIST_WINDOW_MS)]);
  });

  it('accepts the last sign-up under the cap', async () => {
    const { result, stored } = signUp(family, Effect.void, false, WAITLIST_CAP - 1);
    expect(Exit.isSuccess(await result)).toBe(true);
    expect(stored).toHaveLength(1);
  });

  it('reports a database failure as one', async () => {
    const { result } = signUp(family, Effect.fail(new SqlError({ cause: 'down', message: 'down' })));
    expect(failureTag(await result)).toBe('DaycareWaitlistRepoError');
  });
});

const entry: DaycareWaitlistEntry = {
  id: '0193b0b0-0000-7000-8000-000000000001',
  kind: 'family',
  name: 'Priya, "PT" Tester',
  email: 'priya@example.com',
  phone: '=1+2',
  postalCode: 'L5B 1M4',
  children: 2,
  childAges: null,
  startWhen: null,
  daycareName: null,
  spots: null,
  agesAccepted: null,
  notes: 'Line one\nline two',
  language: 'en',
  consentedAt: NOW,
  createdAt: NOW,
  updatedAt: NOW
};

const list = (grants: ReadonlyArray<string>, listLive = Effect.succeed([entry])) =>
  Effect.runPromiseExit(
    listProgram(new Headers()).pipe(
      Effect.provide(
        Layer.mergeAll(
          makeDaycareWaitlistRepoTest({ listLive: () => listLive }),
          makeAuthServiceTest({
            getSession: () =>
              Effect.succeed({ user: { id: 'admin-1' }, session: { id: 'session-1' } }),
            userHasPermission: (_headers, permissions) =>
              Effect.succeed(
                Object.entries(permissions).every(([resource, actions]) =>
                  (actions as Array<string>).every((action) =>
                    grants.includes(`${resource}:${action}`)
                  )
                )
              )
          } as never),
          makeUserRepoTest({
            findById: (id) => Effect.succeed({ id, name: id, email: `${id}@x.test` } as User),
            findByEmail: () => Effect.die('unused')
          }),
          makeSessionRepoTest({
            findById: () => Effect.succeed({ id: 'session-1', userId: 'admin-1' } as Session)
          })
        )
      )
    ) as Effect.Effect<Array<DaycareWaitlistEntry>, { _tag: string }>
  );

describe('listProgram', () => {
  it('lists the sign-ups for someone allowed to', async () => {
    const exit = await list(['daycareWaitlist:list']);
    expect(Exit.isSuccess(exit) && exit.value).toEqual([entry]);
  });

  it('refuses someone without the permission', async () => {
    expect(failureTag(await list([]))).toBe('ForbiddenError');
  });

  it('reports a database failure as one', async () => {
    const down = Effect.fail(new SqlError({ cause: 'down', message: 'down' }));
    expect(failureTag(await list(['daycareWaitlist:list'], down))).toBe(
      'DaycareWaitlistRepoError'
    );
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks, and defuses spreadsheet formulas', () => {
    const [header, row] = toCsv([entry]).split('\r\n');
    expect(header.startsWith('Signed up,Updated,Type,Name,Email,Phone')).toBe(true);
    expect(row).toContain('"Priya, ""PT"" Tester"');
    expect(row).toContain(",'=1+2,");
    expect(toCsv([entry])).toContain('"Line one\nline two"');
  });
});

describe('landingOriginFor', () => {
  it('allows only the landing site that belongs to this api', () => {
    expect(landingOriginFor('https://poppynz.com', 'app.poppynz.com')).toBe('https://poppynz.com');
    expect(landingOriginFor('https://staging.poppynz.com', 'app.staging.poppynz.com')).toBe(
      'https://staging.poppynz.com'
    );
    expect(landingOriginFor('https://evil.test', 'app.poppynz.com')).toBeNull();
    expect(landingOriginFor('http://poppynz.com', 'app.poppynz.com')).toBeNull();
    expect(landingOriginFor('not a url', 'app.poppynz.com')).toBeNull();
    expect(landingOriginFor('https://poppynz.com', undefined)).toBeNull();
  });
});

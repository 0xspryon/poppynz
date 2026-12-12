import { SqlError } from '@effect/sql/SqlError';
import {
  makeGiftPledgeRepoTest,
  makeSessionRepoTest,
  makeUserRepoTest,
  type GiftNeedsInput,
  type GiftPledge,
  type GiftPledgeInput,
  type Session,
  type SubmissionLimit,
  type SubmissionLimits,
  type User
} from '@repo/db';
import type { GiftConfirmMail } from '@repo/mail';
import { Cause, Effect, Exit, Layer, ManagedRuntime, Option } from 'effect';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import type { HonoEnv } from '@/api/app-env';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import { MailerError, makeMailerTest, type FormSubmissionMail } from '@/api/lib/mailer';
import { giftPledgesRoute } from './gift-pledges';
import {
  CERTIFICATE_LINK_DAYS,
  CONFIRM_LINK_DAYS,
  confirmGiftProgram,
  createGiftProgram,
  getGiftProgram,
  listGiftsProgram,
  setGiftStatusProgram,
  shareNeedsProgram
} from './gift-pledges.handler';

const NOW = new Date('2026-12-11T15:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY_MS);
const ORIGIN = 'https://app.poppynz.test';
const TOKEN = '11111111-1111-4111-8111-111111111111';

const body = {
  giverName: ' Priya ',
  giverEmail: 'Priya@Example.com',
  recipientName: 'Dana',
  recipientEmail: 'Dana@Example.com',
  amountCents: 10_000,
  occasion: 'new_baby',
  design: 'magenta',
  message: 'Rest up!',
  deliverOn: '2026-12-25',
  language: 'en'
};

const gift = (overrides: Partial<GiftPledge> = {}): GiftPledge => ({
  id: '22222222-2222-4222-8222-222222222222',
  giverToken: TOKEN,
  recipientToken: TOKEN,
  giverName: 'Priya',
  giverEmail: 'priya@example.com',
  recipientName: 'Dana',
  recipientEmail: 'dana@example.com',
  amountCents: 10_000,
  occasion: 'new_baby',
  design: 'magenta',
  message: 'Rest up!',
  deliverOn: '2026-12-25',
  language: 'en',
  confirmedAt: NOW,
  deliveredAt: null,
  deliveryAttempts: 0,
  deliveryFailedAt: null,
  postalCode: null,
  needs: null,
  needsNote: null,
  needsSharedAt: null,
  status: 'open',
  createdAt: NOW,
  updatedAt: NOW,
  deletedAt: null,
  ...overrides
});

const failureTag = <A, E extends { _tag: string }>(exit: Exit.Exit<A, E>) =>
  Exit.isFailure(exit) ? Option.getOrUndefined(Cause.failureOption(exit.cause))?._tag : undefined;
const failure = <A, E>(exit: Exit.Exit<A, E>) =>
  Exit.isFailure(exit) ? Option.getOrUndefined(Cause.failureOption(exit.cause)) : undefined;

const sqlError = new SqlError({ cause: new Error('down'), message: 'down' });

const create = async (
  input: unknown,
  options: { limited?: SubmissionLimit; mailFails?: boolean; now?: Date; repoFails?: boolean } = {}
) => {
  const stored: Array<GiftPledgeInput> = [];
  const mailed: Array<GiftConfirmMail> = [];
  const limits: Array<SubmissionLimits> = [];
  const exit = await Effect.runPromiseExit(
    createGiftProgram(input, options.now ?? NOW, ORIGIN).pipe(
      Effect.provide(
        Layer.mergeAll(
          makeGiftPledgeRepoTest({
            create: (row, _at, given) => {
              limits.push(given);
              if (options.repoFails) return Effect.fail(sqlError);
              if (options.limited) return Effect.succeed({ limited: options.limited, gift: null });
              stored.push(row);
              return Effect.succeed({ limited: null, gift: gift({ ...row, confirmedAt: null }) });
            }
          }),
          makeMailerTest({
            sendGiftConfirm: (mail) =>
              options.mailFails
                ? Effect.fail(new MailerError({ cause: 'down' }))
                : Effect.sync(() => void mailed.push(mail))
          })
        )
      )
    )
  );
  return { exit, stored, mailed, limits };
};

describe('createGiftProgram', () => {
  it('stores the pledge and emails only the giver, to confirm', async () => {
    const { exit, stored, mailed } = await create(body);
    expect(Exit.isSuccess(exit)).toBe(true);
    expect(stored[0]).toMatchObject({
      giverName: 'Priya',
      giverEmail: 'priya@example.com',
      recipientEmail: 'dana@example.com',
      amountCents: 10_000,
      deliverOn: '2026-12-25'
    });
    expect(stored[0]!.giverToken).not.toBe(stored[0]!.recipientToken);
    expect(mailed).toHaveLength(1);
    expect(mailed[0]).toMatchObject({
      email: 'priya@example.com',
      link: `${ORIGIN}/gift/confirm/${stored[0]!.giverToken}`
    });
    // The giver's words are in no email.
    expect(JSON.stringify(mailed[0])).not.toContain('Rest up');
  });

  it.each([
    ['under $25', { amountCents: 2400 }],
    ['over $1,000', { amountCents: 100_100 }],
    ['part dollars', { amountCents: 5050 }],
    ['a past day', { deliverOn: '2026-12-10' }],
    ['a day over a year away', { deliverOn: '2027-12-13' }],
    ['a day that does not exist', { deliverOn: '2027-02-30' }],
    ['a link as a name', { giverName: 'win at prizes.com' }],
    ['a bad email', { recipientEmail: 'dana' }],
    ['an unknown occasion', { occasion: 'heist' }]
  ])('refuses %s', async (_label, change) => {
    const { exit, stored, mailed } = await create({ ...body, ...change });
    expect(failureTag(exit)).toBe('RequestValidationError');
    expect(stored).toEqual([]);
    expect(mailed).toEqual([]);
  });

  it("takes the visitor's own today when Toronto is already on tomorrow", async () => {
    // 00:30 on the 12th in Toronto is 21:30 on the 11th in Vancouver.
    const now = new Date('2026-12-12T05:30:00Z');
    expect(Exit.isSuccess((await create({ ...body, deliverOn: '2026-12-11' }, { now })).exit)).toBe(
      true
    );
    // The 10th is over everywhere.
    expect(failureTag((await create({ ...body, deliverOn: '2026-12-10' }, { now })).exit)).toBe(
      'RequestValidationError'
    );
  });

  it('drops a filled honeypot quietly', async () => {
    const { exit, stored, mailed } = await create({ ...body, website: 'x' });
    expect(Exit.isSuccess(exit)).toBe(true);
    expect([stored, mailed]).toEqual([[], []]);
  });

  it('allows 2 gifts per giver email in 2 minutes and 15 a minute site-wide', async () => {
    const { limits } = await create(body);
    expect(limits).toEqual([
      {
        email: { max: 2, since: new Date(NOW.getTime() - 120_000) },
        site: { max: 15, since: new Date(NOW.getTime() - 60_000) }
      }
    ]);
  });

  it.each([
    ['email', 120],
    ['site', 60]
  ] as const)(
    'refuses a gift over the %s limit, saying when to retry',
    async (limited, seconds) => {
      const { exit, mailed } = await create(body, { limited });
      expect(failure(exit)).toMatchObject({
        _tag: 'GiftPledgeRateLimitedError',
        retryAfterSeconds: seconds
      });
      expect(mailed).toEqual([]);
    }
  );

  it('says when the confirmation could not be sent, and translates a database failure', async () => {
    expect(failureTag((await create(body, { mailFails: true })).exit)).toBe(
      'GiftConfirmationMailError'
    );
    expect(failureTag((await create(body, { repoFails: true })).exit)).toBe('GiftPledgeRepoError');
  });
});

describe('the emailed links', () => {
  const confirm = (token: string, found: GiftPledge | null) => {
    const confirmed: Array<string> = [];
    return Effect.runPromiseExit(
      confirmGiftProgram(token, NOW).pipe(
        Effect.provide(
          makeGiftPledgeRepoTest({
            findForGiver: () => Effect.succeed(found),
            confirm: (giverToken) => Effect.sync(() => (confirmed.push(giverToken), found))
          })
        )
      )
    ).then((exit) => ({ exit, confirmed }));
  };

  it('confirms, and refuses an unknown or malformed link', async () => {
    expect((await confirm(TOKEN, gift({ confirmedAt: null }))).exit).toEqual(
      Exit.succeed({ recipientName: 'Dana', deliverOn: '2026-12-25' })
    );
    expect(failureTag((await confirm(TOKEN, null)).exit)).toBe('GiftPledgeNotFoundError');
    expect(failureTag((await confirm('nope', gift())).exit)).toBe('GiftPledgeNotFoundError');
  });

  it('no longer confirms a closed pledge, or one left unconfirmed too long', async () => {
    for (const found of [
      gift({ status: 'closed' }),
      gift({ confirmedAt: null, createdAt: daysAgo(CONFIRM_LINK_DAYS + 1) })
    ]) {
      const { exit, confirmed } = await confirm(TOKEN, found);
      expect(failureTag(exit)).toBe('GiftPledgeClosedError');
      expect(confirmed).toEqual([]);
    }
  });

  it('keeps answering a link that was used in time', async () => {
    const old = daysAgo(CONFIRM_LINK_DAYS + 1);
    expect(
      Exit.isSuccess((await confirm(TOKEN, gift({ createdAt: old, confirmedAt: old }))).exit)
    ).toBe(true);
    const unused = gift({ confirmedAt: null, createdAt: daysAgo(CONFIRM_LINK_DAYS - 1) });
    expect(Exit.isSuccess((await confirm(TOKEN, unused)).exit)).toBe(true);
  });

  const certificate = (found: GiftPledge | null) =>
    Effect.runPromiseExit(
      getGiftProgram(TOKEN, NOW).pipe(
        Effect.provide(makeGiftPledgeRepoTest({ findForRecipient: () => Effect.succeed(found) }))
      )
    );

  it("shows the certificate, with the giver's message, without anyone's email", async () => {
    const exit = await certificate(gift());
    expect(Exit.isSuccess(exit) && exit.value).toMatchObject({
      giverName: 'Priya',
      amountCents: 10_000,
      message: 'Rest up!',
      needsShared: false
    });
    expect(JSON.stringify(exit)).not.toContain('@');
  });

  it('says a closed pledge or an old link is no longer available', async () => {
    const old = daysAgo(CERTIFICATE_LINK_DAYS + 1);
    expect(failureTag(await certificate(gift({ status: 'closed' })))).toBe('GiftPledgeClosedError');
    expect(failureTag(await certificate(gift({ confirmedAt: old, deliveredAt: old })))).toBe(
      'GiftPledgeClosedError'
    );
    expect(failureTag(await certificate(gift({ confirmedAt: old })))).toBe('GiftPledgeClosedError');
    expect(failureTag(await certificate(null))).toBe('GiftPledgeNotFoundError');
  });

  it('counts the year from when the certificate was sent', async () => {
    // Confirmed long ago for a later day, and sent a month ago.
    const dated = gift({
      confirmedAt: daysAgo(CERTIFICATE_LINK_DAYS + 1),
      deliveredAt: daysAgo(30),
      status: 'helper_found'
    });
    expect(Exit.isSuccess(await certificate(dated))).toBe(true);
  });

  it('translates a database failure', async () => {
    const exit = await Effect.runPromiseExit(
      getGiftProgram(TOKEN, NOW).pipe(
        Effect.provide(makeGiftPledgeRepoTest({ findForRecipient: () => Effect.fail(sqlError) }))
      )
    );
    expect(failureTag(exit)).toBe('GiftPledgeRepoError');
  });
});

describe('shareNeedsProgram', () => {
  const share = (
    input: unknown,
    options: { mailFails?: boolean; found?: GiftPledge | null; lostRace?: boolean } = {}
  ) => {
    const forms: Array<FormSubmissionMail> = [];
    const saved: Array<GiftNeedsInput> = [];
    const found = options.found === undefined ? gift() : options.found;
    return Effect.runPromiseExit(
      shareNeedsProgram(TOKEN, input, NOW).pipe(
        Effect.provide(
          Layer.mergeAll(
            makeGiftPledgeRepoTest({
              findForRecipient: () => Effect.succeed(found),
              shareNeeds: (_token, needs, at) =>
                Effect.sync(() => {
                  if (options.lostRace) return null;
                  saved.push(needs);
                  return gift({ ...needs, needsSharedAt: at });
                })
            }),
            makeMailerTest({
              sendFormSubmission: (mail) =>
                options.mailFails
                  ? Effect.fail(new MailerError({ cause: 'down' }))
                  : Effect.sync(() => void forms.push(mail))
            })
          )
        )
      )
    ).then((exit) => ({ exit, forms, saved }));
  };
  const needs = { postalCode: 'l5b 1m4', needs: ['childcare', 'meals'] };

  it('saves the area and needs and tells the team', async () => {
    const { exit, forms } = await share(needs);
    expect(Exit.isSuccess(exit) && exit.value.needsShared).toBe(true);
    expect(forms[0]!.subject).toContain('L5B 1M4');
    expect(forms[0]!.lines).toContain('Needs: childcare, meals');
  });

  it('takes the needs once: sending again saves nothing and emails nobody', async () => {
    const shared = gift({ postalCode: 'L5B 1M4', needs: ['meals'], needsSharedAt: NOW });
    for (const options of [{ found: shared }, { lostRace: true }]) {
      const { exit, forms, saved } = await share(needs, options);
      expect(Exit.isSuccess(exit) && exit.value.needsShared).toBe(true);
      expect([forms, saved]).toEqual([[], []]);
    }
  });

  it('refuses a closed pledge and an unknown link', async () => {
    const closed = await share(needs, { found: gift({ status: 'closed' }) });
    expect(failureTag(closed.exit)).toBe('GiftPledgeClosedError');
    expect(closed.saved).toEqual([]);
    expect(failureTag((await share(needs, { found: null })).exit)).toBe('GiftPledgeNotFoundError');
  });

  it('still succeeds when the team email fails', async () => {
    const { exit } = await share({ postalCode: 'L5B', needs: ['other'] }, { mailFails: true });
    expect(Exit.isSuccess(exit)).toBe(true);
  });

  it('needs a postal code and at least one kind of help', async () => {
    for (const bad of [
      { postalCode: '90210', needs: ['meals'] },
      { postalCode: 'L5B 1M4', needs: [] }
    ]) {
      expect(failureTag((await share(bad)).exit)).toBe('RequestValidationError');
    }
  });
});

describe('the public responses', () => {
  const request = (
    repo: Parameters<typeof makeGiftPledgeRepoTest>[0],
    path: string,
    init?: RequestInit
  ) => {
    const runtime = ManagedRuntime.make(
      Layer.mergeAll(makeGiftPledgeRepoTest(repo), makeMailerTest({}))
    );
    return new Hono<HonoEnv>()
      .use('*', async (c, next) => {
        c.set('runtime', runtime as never);
        await next();
      })
      .route('/', giftPledgesRoute)
      .request(path, init);
  };
  const post = { method: 'POST', headers: { 'Content-Type': 'application/json' } };

  it.each([
    ['email', '120'],
    ['site', '60']
  ] as const)('answer 429 with Retry-After for the %s limit', async (limited, seconds) => {
    const response = await request({ create: () => Effect.succeed({ limited, gift: null }) }, '/', {
      ...post,
      body: JSON.stringify(body)
    });
    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe(seconds);
    expect(await response.json()).toMatchObject({ error: { code: 'GIFT_PLEDGES_BUSY' } });
  });

  it('answer 410 for a closed pledge and 404 for an unknown link', async () => {
    const closed = await request(
      { findForRecipient: () => Effect.succeed(gift({ status: 'closed' })) },
      `/${TOKEN}`
    );
    expect(closed.status).toBe(410);
    expect(await closed.json()).toMatchObject({ error: { code: 'GIFT_PLEDGE_CLOSED' } });
    expect((await request({}, `/${TOKEN}`)).status).toBe(404);
  });
});

describe('admin', () => {
  const layer = (allowed: boolean) =>
    Layer.mergeAll(
      makeAuthServiceTest({
        getSession: () =>
          Effect.succeed({ session: { id: 's1' } as never, user: { id: 'admin' } as never }),
        userHasPermission: () => Effect.succeed(allowed)
      } as never),
      makeSessionRepoTest({ findById: () => Effect.succeed({ id: 's1' } as Session) }),
      makeUserRepoTest({ findById: () => Effect.succeed({ id: 'admin' } as User) }),
      makeGiftPledgeRepoTest({
        listConfirmed: () => Effect.succeed([gift({ deliveryFailedAt: NOW })]),
        setStatus: (_id, status) => Effect.succeed(gift({ status }))
      })
    );

  it('lists pledges without the private links, and shows a failed certificate', async () => {
    const list = await Effect.runPromise(
      listGiftsProgram(new Headers()).pipe(Effect.provide(layer(true)))
    );
    expect(list.gifts[0]).toMatchObject({
      recipientName: 'Dana',
      status: 'open',
      deliveryFailedAt: NOW
    });
    expect(JSON.stringify(list)).not.toContain(TOKEN);
  });

  it('marks a helper found, and refuses an unknown status', async () => {
    const run = (status: string) =>
      Effect.runPromiseExit(
        setGiftStatusProgram(new Headers(), gift().id, { status }, NOW).pipe(
          Effect.provide(layer(true))
        )
      );
    expect(await run('helper_found')).toEqual(
      Exit.succeed({ id: gift().id, status: 'helper_found' })
    );
    expect(failureTag(await run('paid'))).toBe('RequestValidationError');
  });

  it('refuses without the permission', async () => {
    const list = await Effect.runPromiseExit(
      listGiftsProgram(new Headers()).pipe(Effect.provide(layer(false)))
    );
    const set = await Effect.runPromiseExit(
      setGiftStatusProgram(new Headers(), gift().id, { status: 'closed' }, NOW).pipe(
        Effect.provide(layer(false))
      )
    );
    expect([failureTag(list), failureTag(set)]).toEqual(['ForbiddenError', 'ForbiddenError']);
  });
});

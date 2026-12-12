import { SqlError } from '@effect/sql/SqlError';
import {
  makeGiftPledgeRepoTest,
  makeSessionRepoTest,
  makeUserRepoTest,
  type GiftPledge,
  type GiftPledgeInput,
  type Session,
  type User
} from '@repo/db';
import type { GiftConfirmMail } from '@repo/mail';
import { Cause, Effect, Exit, Layer, Option } from 'effect';
import { describe, expect, it } from 'vitest';
import { makeAuthServiceTest } from '@/api/lib/effect-auth';
import { MailerError, makeMailerTest, type FormSubmissionMail } from '@/api/lib/mailer';
import {
  confirmGiftProgram,
  createGiftProgram,
  getGiftProgram,
  GIFT_CAP,
  listGiftsProgram,
  setGiftStatusProgram,
  shareNeedsProgram
} from './gift-pledges.handler';

const NOW = new Date('2026-12-11T15:00:00Z');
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

const sqlError = new SqlError({ cause: new Error('down'), message: 'down' });

const create = async (input: unknown, options: { recent?: number; mailFails?: boolean } = {}) => {
  const stored: Array<GiftPledgeInput> = [];
  const mailed: Array<GiftConfirmMail> = [];
  const exit = await Effect.runPromiseExit(
    createGiftProgram(input, NOW, ORIGIN).pipe(
      Effect.provide(
        Layer.mergeAll(
          makeGiftPledgeRepoTest({
            countSince: () => Effect.succeed(options.recent ?? 0),
            create: (row) =>
              Effect.sync(() => {
                stored.push(row);
                return gift({ ...row, confirmedAt: null });
              })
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
  return { exit, stored, mailed };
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
    // The giver's words are not in an email nobody has confirmed.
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

  it('drops a filled honeypot quietly', async () => {
    const { exit, stored, mailed } = await create({ ...body, website: 'x' });
    expect(Exit.isSuccess(exit)).toBe(true);
    expect([stored, mailed]).toEqual([[], []]);
  });

  it('stops a flood, and says when the confirmation could not be sent', async () => {
    expect(failureTag((await create(body, { recent: GIFT_CAP })).exit)).toBe('GiftPledgeBusyError');
    expect(failureTag((await create(body, { mailFails: true })).exit)).toBe(
      'GiftConfirmationMailError'
    );
  });
});

describe('the emailed links', () => {
  it('confirms, and refuses an unknown or malformed link', async () => {
    const run = (token: string, found: GiftPledge | null) =>
      Effect.runPromiseExit(
        confirmGiftProgram(token, NOW).pipe(
          Effect.provide(makeGiftPledgeRepoTest({ confirm: () => Effect.succeed(found) }))
        )
      );
    expect(await run(TOKEN, gift())).toEqual(
      Exit.succeed({ recipientName: 'Dana', deliverOn: '2026-12-25' })
    );
    expect(failureTag(await run(TOKEN, null))).toBe('GiftPledgeNotFoundError');
    expect(failureTag(await run('nope', gift()))).toBe('GiftPledgeNotFoundError');
  });

  it("shows the certificate without anyone's email", async () => {
    const certificate = await Effect.runPromise(
      getGiftProgram(TOKEN).pipe(
        Effect.provide(makeGiftPledgeRepoTest({ findForRecipient: () => Effect.succeed(gift()) }))
      )
    );
    expect(certificate).toMatchObject({
      giverName: 'Priya',
      amountCents: 10_000,
      needsShared: false
    });
    expect(JSON.stringify(certificate)).not.toContain('@');
  });

  it('translates a database failure', async () => {
    const exit = await Effect.runPromiseExit(
      getGiftProgram(TOKEN).pipe(
        Effect.provide(makeGiftPledgeRepoTest({ findForRecipient: () => Effect.fail(sqlError) }))
      )
    );
    expect(failureTag(exit)).toBe('GiftPledgeRepoError');
  });
});

describe('shareNeedsProgram', () => {
  const share = (input: unknown, mailFails = false) => {
    const forms: Array<FormSubmissionMail> = [];
    return Effect.runPromiseExit(
      shareNeedsProgram(TOKEN, input, NOW).pipe(
        Effect.provide(
          Layer.mergeAll(
            makeGiftPledgeRepoTest({
              shareNeeds: (_token, needs, at) =>
                Effect.succeed(gift({ ...needs, needsSharedAt: at }))
            }),
            makeMailerTest({
              sendFormSubmission: (mail) =>
                mailFails
                  ? Effect.fail(new MailerError({ cause: 'down' }))
                  : Effect.sync(() => void forms.push(mail))
            })
          )
        )
      )
    ).then((exit) => ({ exit, forms }));
  };

  it('saves the area and needs and tells the team', async () => {
    const { exit, forms } = await share({ postalCode: 'l5b 1m4', needs: ['childcare', 'meals'] });
    expect(Exit.isSuccess(exit) && exit.value.needsShared).toBe(true);
    expect(forms[0]!.subject).toContain('L5B 1M4');
    expect(forms[0]!.lines).toContain('Needs: childcare, meals');
  });

  it('still succeeds when the team email fails', async () => {
    const { exit } = await share({ postalCode: 'L5B', needs: ['other'] }, true);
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
        listConfirmed: () => Effect.succeed([gift()]),
        setStatus: (_id, status) => Effect.succeed(gift({ status }))
      })
    );

  it('lists pledges without the private links', async () => {
    const list = await Effect.runPromise(
      listGiftsProgram(new Headers()).pipe(Effect.provide(layer(true)))
    );
    expect(list.gifts[0]).toMatchObject({ recipientName: 'Dana', status: 'open' });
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

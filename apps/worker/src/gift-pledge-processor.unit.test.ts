import { makeGiftPledgeRepoTest, type GiftPledge } from '@repo/db';
import { MailerError, makeMailerTest, type GiftCertificateMail } from '@repo/mail';
import { Effect, Layer } from 'effect';
import { afterEach, describe, expect, it, vi } from 'vitest';

const reportError = vi.hoisted(() => vi.fn());
vi.mock('@repo/observability', () => ({ reportError }));

import { MAX_DELIVERY_ATTEMPTS, processGiftPledges } from './gift-pledge-processor';

const gift = (id: string, deliverOn: string | null) =>
  ({
    id,
    recipientToken: `token-${id}`,
    giverName: 'Priya',
    recipientName: 'Dana',
    recipientEmail: `${id}@example.com`,
    amountCents: 10_000,
    message: 'Rest up! https://spam.test',
    deliverOn,
    language: 'fr'
  }) as GiftPledge;

// Stands in for a database failure (the worker has no @effect/sql of its own).
const sqlError = { _tag: 'SqlError', message: 'down' } as never;

const run = async (
  now: Date,
  gifts: Array<GiftPledge>,
  options: {
    failing?: ReadonlyArray<string>;
    /** Whether the failed try was the last allowed one. */
    lastTry?: boolean;
    stampFails?: boolean;
    countFails?: boolean;
  } = {}
) => {
  const sent: Array<GiftCertificateMail> = [];
  const delivered: Array<string> = [];
  const days: Array<string> = [];
  const failures: Array<{ id: string; maxAttempts: number }> = [];
  const summary = await Effect.runPromise(
    processGiftPledges(now, 'https://app.test').pipe(
      Effect.provide(
        Layer.mergeAll(
          makeGiftPledgeRepoTest({
            listDue: (today) => Effect.sync(() => (days.push(today), gifts)),
            markDelivered: (id) =>
              options.stampFails
                ? Effect.fail(sqlError)
                : Effect.sync(() => void delivered.push(id)),
            recordDeliveryFailure: (id, _at, maxAttempts) =>
              options.countFails
                ? Effect.fail(sqlError)
                : Effect.sync(() => {
                    failures.push({ id, maxAttempts });
                    return options.lastTry ?? false;
                  })
          }),
          makeMailerTest({
            sendGiftCertificate: (mail) =>
              (options.failing ?? []).includes(mail.email)
                ? Effect.fail(new MailerError({ cause: 'down' }))
                : Effect.sync(() => void sent.push(mail))
          })
        )
      )
    )
  );
  return { summary, sent, delivered, days, failures };
};

afterEach(() => reportError.mockReset());

describe('processGiftPledges', () => {
  it('sends an undated gift at once, with its own link and key', async () => {
    const { sent, delivered } = await run(new Date('2026-12-11T05:30:00Z'), [gift('a', null)]);
    expect(sent[0]).toMatchObject({
      link: 'https://app.test/gift/token-a',
      idempotencyKey: 'gift-certificate-a',
      locale: 'fr'
    });
    expect(delivered).toEqual(['a']);
  });

  it("leaves the giver's message out of the email", async () => {
    const { sent } = await run(new Date('2026-12-11T05:30:00Z'), [gift('a', null)]);
    expect(JSON.stringify(sent[0])).not.toContain('Rest up');
    expect(sent[0]).not.toHaveProperty('message');
  });

  it('waits for 8 a.m. Toronto time on the chosen day', async () => {
    const dated = [gift('b', '2026-12-25')];
    // 02:00 UTC on the 25th is still the 24th in Toronto.
    expect((await run(new Date('2026-12-25T02:00:00Z'), [])).days).toEqual(['2026-12-24']);
    expect((await run(new Date('2026-12-25T12:59:00Z'), dated)).sent).toEqual([]);
    expect((await run(new Date('2026-12-25T13:00:00Z'), dated)).delivered).toEqual(['b']);
  });

  it('sends a gift dated before today in Toronto at once', async () => {
    // A visitor further west chose their own "today", already past in Toronto.
    const { delivered } = await run(new Date('2026-12-12T05:30:00Z'), [gift('w', '2026-12-11')]);
    expect(delivered).toEqual(['w']);
  });

  it('counts a failed try, leaves it for the next run and still sends the others', async () => {
    const { summary, delivered, failures } = await run(
      new Date('2026-12-11T15:00:00Z'),
      [gift('a', null), gift('c', null)],
      { failing: ['a@example.com'] }
    );
    expect(summary).toEqual({ delivered: 1, failed: 1, gaveUp: 0 });
    expect(delivered).toEqual(['c']);
    expect(failures).toEqual([{ id: 'a', maxAttempts: MAX_DELIVERY_ATTEMPTS }]);
    expect(reportError).not.toHaveBeenCalled();
  });

  it('gives up after the last try and reports it', async () => {
    const { summary } = await run(new Date('2026-12-11T15:00:00Z'), [gift('a', null)], {
      failing: ['a@example.com'],
      lastTry: true
    });
    expect(summary).toEqual({ delivered: 0, failed: 1, gaveUp: 1 });
    expect(reportError).toHaveBeenCalledTimes(1);
    expect(reportError.mock.calls[0]![0]).toBeInstanceOf(MailerError);
    expect(reportError.mock.calls[0]![1]).toMatchObject({
      tags: { step: 'gift-certificate' },
      extra: { giftPledgeId: 'a' }
    });
  });

  it('does not count a try when only the delivered stamp failed', async () => {
    const { summary, sent, failures } = await run(
      new Date('2026-12-11T15:00:00Z'),
      [gift('a', null)],
      { stampFails: true }
    );
    expect(sent).toHaveLength(1);
    expect(summary).toEqual({ delivered: 0, failed: 1, gaveUp: 0 });
    expect(failures).toEqual([]);
  });

  it('carries on when a failed try could not be counted', async () => {
    const { summary, delivered } = await run(
      new Date('2026-12-11T15:00:00Z'),
      [gift('a', null), gift('c', null)],
      { failing: ['a@example.com'], countFails: true }
    );
    expect(summary).toEqual({ delivered: 1, failed: 1, gaveUp: 0 });
    expect(delivered).toEqual(['c']);
    expect(reportError).not.toHaveBeenCalled();
  });
});

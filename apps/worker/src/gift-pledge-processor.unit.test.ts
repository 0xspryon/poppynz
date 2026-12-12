import { makeGiftPledgeRepoTest, type GiftPledge } from '@repo/db';
import { MailerError, makeMailerTest, type GiftCertificateMail } from '@repo/mail';
import { Effect, Layer } from 'effect';
import { describe, expect, it } from 'vitest';
import { processGiftPledges } from './gift-pledge-processor';

const gift = (id: string, deliverOn: string | null) =>
  ({
    id,
    recipientToken: `token-${id}`,
    giverName: 'Priya',
    recipientName: 'Dana',
    recipientEmail: `${id}@example.com`,
    amountCents: 10_000,
    message: null,
    deliverOn,
    language: 'fr'
  }) as GiftPledge;

const run = async (now: Date, gifts: Array<GiftPledge>, failing: ReadonlyArray<string> = []) => {
  const sent: Array<GiftCertificateMail> = [];
  const delivered: Array<string> = [];
  const days: Array<string> = [];
  const summary = await Effect.runPromise(
    processGiftPledges(now, 'https://app.test').pipe(
      Effect.provide(
        Layer.mergeAll(
          makeGiftPledgeRepoTest({
            listDue: (today) => Effect.sync(() => (days.push(today), gifts)),
            markDelivered: (id) => Effect.sync(() => void delivered.push(id))
          }),
          makeMailerTest({
            sendGiftCertificate: (mail) =>
              failing.includes(mail.email)
                ? Effect.fail(new MailerError({ cause: 'down' }))
                : Effect.sync(() => void sent.push(mail))
          })
        )
      )
    )
  );
  return { summary, sent, delivered, days };
};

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

  it('waits for 8 a.m. Toronto time on the chosen day', async () => {
    const dated = [gift('b', '2026-12-25')];
    // 02:00 UTC on the 25th is still the 24th in Toronto.
    expect((await run(new Date('2026-12-25T02:00:00Z'), [])).days).toEqual(['2026-12-24']);
    expect((await run(new Date('2026-12-25T12:59:00Z'), dated)).sent).toEqual([]);
    expect((await run(new Date('2026-12-25T13:00:00Z'), dated)).delivered).toEqual(['b']);
  });

  it('leaves a failed one for the next run and still sends the others', async () => {
    const { summary, delivered } = await run(
      new Date('2026-12-11T15:00:00Z'),
      [gift('a', null), gift('c', null)],
      ['a@example.com']
    );
    expect(summary).toEqual({ delivered: 1, failed: 1 });
    expect(delivered).toEqual(['c']);
  });
});

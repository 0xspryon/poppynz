import { GiftPledgeRepo } from '@repo/db';
import { Mailer } from '@repo/mail';
import { Effect } from 'effect';

/** Gifts dated for a day arrive from this hour, Toronto time. */
const DELIVERY_HOUR = 8;

const torontoNow = (now: Date) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23'
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value])
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
};

/**
 * Sends the certificates of confirmed gift pledges (Kay, 2026-12-11): at the
 * next tick when no day was chosen, else on that day from 8 a.m. Toronto
 * time. One that fails is tried again at the next tick; the idempotency key
 * stops a second copy when only the "delivered" stamp failed.
 */
export const processGiftPledges = (now: Date, uiOrigin: string) =>
  Effect.gen(function* () {
    const repo = yield* GiftPledgeRepo;
    const mailer = yield* Mailer;
    const { day, hour } = torontoNow(now);
    let delivered = 0;
    let failed = 0;
    for (const gift of yield* repo.listDue(day)) {
      if (gift.deliverOn === day && hour < DELIVERY_HOUR) continue;
      const sent = yield* mailer
        .sendGiftCertificate({
          email: gift.recipientEmail,
          giverName: gift.giverName,
          recipientName: gift.recipientName,
          amountCents: gift.amountCents,
          message: gift.message,
          link: `${uiOrigin}/gift/${gift.recipientToken}`,
          idempotencyKey: `gift-certificate-${gift.id}`,
          locale: gift.language === 'fr' ? 'fr' : 'en'
        })
        .pipe(
          Effect.zipRight(repo.markDelivered(gift.id, now)),
          Effect.as(true),
          Effect.catchAll((error) =>
            Effect.logWarning(`gift certificate ${gift.id} not sent`, error).pipe(Effect.as(false))
          )
        );
      if (sent) delivered += 1;
      else failed += 1;
    }
    return { delivered, failed };
  });

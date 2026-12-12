import { GiftPledgeRepo } from '@repo/db';
import { Mailer } from '@repo/mail';
import { reportError } from '@repo/observability';
import { Effect } from 'effect';

/** Gifts dated for a day arrive from this hour, Toronto time. The default:
 * each environment's hour is GIFT_DELIVERY_HOUR (@repo/env). */
export const DELIVERY_HOUR = 8;

/** A certificate email is tried this many times, one tick (15 minutes) apart:
 * about five hours, enough to outlast a mail outage. Without a bound, an
 * address the provider refuses would be retried for ever. */
export const MAX_DELIVERY_ATTEMPTS = 20;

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
 * time. One whose email fails is tried again at the next tick, up to
 * MAX_DELIVERY_ATTEMPTS times: then the pledge is marked failed (admins see
 * it in the list), the failure is reported, and it is left alone. The
 * idempotency key stops a second copy when only the "delivered" stamp failed.
 * The giver's message is not in the email (see @repo/mail gift-templates).
 */
export const processGiftPledges = (now: Date, uiOrigin: string, deliveryHour = DELIVERY_HOUR) =>
  Effect.gen(function* () {
    const repo = yield* GiftPledgeRepo;
    const mailer = yield* Mailer;
    const { day, hour } = torontoNow(now);
    let delivered = 0;
    let failed = 0;
    let gaveUp = 0;
    for (const gift of yield* repo.listDue(day)) {
      if (gift.deliverOn === day && hour < deliveryHour) continue;
      const outcome = yield* mailer
        .sendGiftCertificate({
          email: gift.recipientEmail,
          giverName: gift.giverName,
          recipientName: gift.recipientName,
          amountCents: gift.amountCents,
          link: `${uiOrigin}/gift/${gift.recipientToken}`,
          idempotencyKey: `gift-certificate-${gift.id}`,
          locale: gift.language === 'fr' ? 'fr' : 'en'
        })
        .pipe(
          Effect.matchEffect({
            onSuccess: () =>
              repo.markDelivered(gift.id, now).pipe(
                Effect.as('delivered' as const),
                // The mail went out; only the stamp is missing. Not a failed
                // try: the next tick sends the same key and stamps again.
                Effect.catchAll((error) =>
                  Effect.logWarning(`gift certificate ${gift.id} not stamped`, error).pipe(
                    Effect.as('failed' as const)
                  )
                )
              ),
            onFailure: (error) =>
              repo.recordDeliveryFailure(gift.id, now, MAX_DELIVERY_ATTEMPTS).pipe(
                // The try could not be counted: it stays due and is counted next time.
                Effect.catchAll((countError) =>
                  Effect.logWarning(
                    `gift certificate ${gift.id}: try not counted`,
                    countError
                  ).pipe(Effect.as(false))
                ),
                Effect.tap((last) =>
                  last
                    ? Effect.sync(() =>
                        reportError(error, {
                          tags: { step: 'gift-certificate' },
                          extra: { giftPledgeId: gift.id, attempts: MAX_DELIVERY_ATTEMPTS }
                        })
                      )
                    : Effect.logWarning(`gift certificate ${gift.id} not sent`, error)
                ),
                Effect.map((last) => (last ? ('gaveUp' as const) : ('failed' as const)))
              )
          })
        );
      if (outcome === 'delivered') delivered += 1;
      else failed += 1;
      if (outcome === 'gaveUp') gaveUp += 1;
    }
    // `failed` counts every certificate not sent this run, given up on or not.
    return { delivered, failed, gaveUp };
  });

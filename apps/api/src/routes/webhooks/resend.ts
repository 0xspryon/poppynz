import { OnboardingMailRepo } from '@repo/db';
import { resendWebhookConfig } from '@repo/env';
import { Effect, Exit, Option, Redacted } from 'effect';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { BaseAppEnv } from '@/api/app-env';

/**
 * Resend webhooks: an address that bounced, or whose owner marked us as spam,
 * gets no more onboarding reminders.
 *
 * Public ingress like the Stripe one: the signature over the raw body is the
 * only authentication, and no secret configured means every delivery is
 * refused. Replays are harmless (the same address is marked again).
 */

const MAX_BODY_BYTES = 256 * 1024;
const TOLERANCE_SECONDS = 5 * 60;
const undeliverable = new Set(['email.bounced', 'email.complained']);

/** Svix's scheme, which Resend signs with: HMAC-SHA256 of `id.timestamp.body`
 * under the base64 secret; the header lists one or more `v1,<signature>`. */
export const verifyResendSignature = (input: {
  secret: string;
  headers: Headers;
  body: string;
  now: Date;
}): boolean => {
  const id = input.headers.get('svix-id');
  const timestamp = input.headers.get('svix-timestamp');
  const signatures = input.headers.get('svix-signature');
  if (!id || !timestamp || !signatures) return false;
  const age = Math.abs(input.now.getTime() / 1000 - Number(timestamp));
  if (!(age <= TOLERANCE_SECONDS)) return false;
  const key = Buffer.from(input.secret.replace(/^whsec_/, ''), 'base64');
  if (key.length === 0) return false;
  const expected = createHmac('sha256', key).update(`${id}.${timestamp}.${input.body}`).digest();
  return signatures.split(' ').some((entry) => {
    const [version, signature = ''] = entry.split(',');
    const given = Buffer.from(signature, 'base64');
    return version === 'v1' && given.length === expected.length && timingSafeEqual(given, expected);
  });
};

/** The addresses a verified event says not to write to again. */
export const undeliverableAddresses = (body: string): Array<string> => {
  try {
    const event = JSON.parse(body) as { type?: unknown; data?: { to?: unknown } } | null;
    if (typeof event?.type !== 'string' || !undeliverable.has(event.type)) return [];
    const to = event.data?.to;
    return (Array.isArray(to) ? to : [to]).filter(
      (address): address is string => typeof address === 'string' && address.length > 0
    );
  } catch {
    return [];
  }
};

export const resendWebhookRoute = new Hono<BaseAppEnv>().post(
  '/',
  bodyLimit({ maxSize: MAX_BODY_BYTES }),
  async (c) => {
    const body = await c.req.text();
    const secret = Effect.runSync(resendWebhookConfig);
    const verified =
      Option.isSome(secret) &&
      verifyResendSignature({
        secret: Redacted.value(secret.value),
        headers: c.req.raw.headers,
        body,
        now: new Date()
      });
    if (!verified) return c.json({ error: 'invalid signature' }, 401);

    const addresses = undeliverableAddresses(body);
    if (addresses.length === 0) return c.json({ received: true });
    const exit = await c
      .get('runtime')
      .runPromiseExit(
        OnboardingMailRepo.pipe(Effect.flatMap((repo) => repo.markBounced(addresses, new Date())))
      );
    // A failure is answered 500, so Resend delivers it again.
    return Exit.isSuccess(exit) ? c.json({ received: true }) : c.json({ error: 'not saved' }, 500);
  }
);

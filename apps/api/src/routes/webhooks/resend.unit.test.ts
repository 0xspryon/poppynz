import { makeOnboardingMailRepoTest } from '@repo/db';
import { Effect, ManagedRuntime } from 'effect';
import { Hono } from 'hono';
import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BaseAppEnv } from '@/api/app-env';
import { resendWebhookRoute } from './resend';

const key = Buffer.from('a test signing key, 32 bytes long');
const bounced = JSON.stringify({ type: 'email.bounced', data: { to: ['gone@example.com'] } });

beforeEach(() => {
  process.env.RESEND_WEBHOOK_SECRET = `whsec_${key.toString('base64')}`;
});
afterEach(() => {
  delete process.env.RESEND_WEBHOOK_SECRET;
});

const signed = (body: string, at = new Date()) => {
  const timestamp = String(Math.floor(at.getTime() / 1000));
  const signature = createHmac('sha256', key).update(`msg_1.${timestamp}.${body}`).digest('base64');
  return {
    'svix-id': 'msg_1',
    'svix-timestamp': timestamp,
    'svix-signature': `v1,b3RoZXI= v1,${signature}`
  };
};

const deliver = async (body: string, headers: Record<string, string>, fails = false) => {
  const marked: Array<string> = [];
  const runtime = ManagedRuntime.make(
    makeOnboardingMailRepoTest({
      markBounced: (emails) =>
        fails ? Effect.die('database is down') : Effect.sync(() => void marked.push(...emails))
    })
  );
  const app = new Hono<BaseAppEnv>()
    .use('*', async (c, next) => {
      c.set('runtime', runtime as never);
      await next();
    })
    .route('/webhooks/resend', resendWebhookRoute);
  const response = await app.request('/webhooks/resend', { method: 'POST', body, headers });
  return { status: response.status, marked };
};

describe('Resend webhook', () => {
  it('marks addresses that bounced or complained', async () => {
    expect(await deliver(bounced, signed(bounced))).toEqual({
      status: 200,
      marked: ['gone@example.com']
    });
    const complained = bounced.replace('bounced', 'complained');
    expect((await deliver(complained, signed(complained))).marked).toEqual(['gone@example.com']);
  });

  it('acknowledges other events without acting on them', async () => {
    for (const body of [bounced.replace('bounced', 'delivered'), 'not json', 'null']) {
      expect(await deliver(body, signed(body))).toEqual({ status: 200, marked: [] });
    }
  });

  it('refuses a missing, wrong or old signature', async () => {
    const refused = { status: 401, marked: [] };
    expect(await deliver(bounced, {})).toEqual(refused);
    expect(await deliver(bounced, signed('something else'))).toEqual(refused);
    expect(await deliver(bounced, signed(bounced, new Date(Date.now() - 10 * 60_000)))).toEqual(
      refused
    );
  });

  it('refuses everything while no secret is set', async () => {
    delete process.env.RESEND_WEBHOOK_SECRET;
    expect((await deliver(bounced, signed(bounced))).status).toBe(401);
  });

  it('answers 500 when it could not be saved, so Resend retries', async () => {
    expect((await deliver(bounced, signed(bounced), true)).status).toBe(500);
  });
});

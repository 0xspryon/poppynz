import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { HonoEnv } from '@/api/app-env';
import { listHandler, signUpHandler } from './daycare-waitlist.handler';

/**
 * The landing site (poppynz.com) posts to the api on app.poppynz.com. Only the
 * landing site that belongs to this api may: its host plus "app." must be the
 * host the request reached (staging.poppynz.com -> app.staging.poppynz.com).
 * The landing site is also served on www., and its forms post from there to
 * the same api, so a leading "www." is not counted. No cookies are sent or
 * needed.
 */
export const landingOriginFor = (origin: string, requestHost: string | undefined) => {
  if (!requestHost) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== 'https:') return null;
    return `app.${url.host.replace(/^www\./, '')}` === requestHost ? origin : null;
  } catch {
    return null;
  }
};

/** Public: the landing page's daycare waitlist form. */
export const daycareWaitlistRoute = new Hono<HonoEnv>()
  .use(
    '*',
    cors({
      origin: (origin, c) => landingOriginFor(origin, c.req.header('host')),
      allowMethods: ['POST'],
      allowHeaders: ['Content-Type'],
      exposeHeaders: ['Retry-After'],
      maxAge: 86400
    })
  )
  .post('/', (c) => signUpHandler(c));

/** Admins (`daycareWaitlist: list`): the sign-ups, as JSON or ?format=csv. */
export const adminDaycareWaitlistRoute = new Hono<HonoEnv>().get('/', (c) => listHandler(c));

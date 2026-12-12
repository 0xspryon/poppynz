import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { HonoEnv } from '@/api/app-env';
import { landingOriginFor } from '../daycare-waitlist/daycare-waitlist';
import {
  confirmGiftHandler,
  createGiftHandler,
  getGiftHandler,
  listGiftsHandler,
  setGiftStatusHandler,
  shareNeedsHandler
} from './gift-pledges.handler';

/** Public: the gift form on poppynz.com, and the links in its two emails. */
export const giftPledgesRoute = new Hono<HonoEnv>()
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
  .post('/', (c) => createGiftHandler(c))
  .post('/confirm/:token', (c) => confirmGiftHandler(c, c.req.param('token')))
  .get('/:token', (c) => getGiftHandler(c, c.req.param('token')))
  .post('/:token/needs', (c) => shareNeedsHandler(c, c.req.param('token')));

/** Admins (`giftPledge`): confirmed pledges and where they stand. */
export const adminGiftPledgesRoute = new Hono<HonoEnv>()
  .get('/', (c) => listGiftsHandler(c))
  .post('/:id/status', (c) => setGiftStatusHandler(c, c.req.param('id')));

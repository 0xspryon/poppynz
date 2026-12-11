import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import {
  adminMajordomoHandler,
  applyMajordomoHandler,
  approveMajordomoHandler,
  declineMajordomoHandler,
  fastTrackHandler,
  myMajordomoHandler,
  revokeMajordomoHandler
} from './majordomo.handler';

/** The signed-in helper's Majordomo progress, and the hug fast track. */
export const majordomoRoute = new Hono<HonoEnv>()
  .get('/', (c) => myMajordomoHandler(c))
  .post('/fast-track', (c) => fastTrackHandler(c))
  .post('/apply', (c) => applyMajordomoHandler(c));

/** Admins: who qualifies, every Majordomo, approve and revoke. */
export const adminMajordomoRoute = new Hono<HonoEnv>()
  .get('/', (c) => adminMajordomoHandler(c))
  .post('/:userId/approve', (c) => approveMajordomoHandler(c, c.req.param('userId')))
  .post('/:userId/decline', (c) => declineMajordomoHandler(c, c.req.param('userId')))
  .post('/:userId/revoke', (c) => revokeMajordomoHandler(c, c.req.param('userId')));

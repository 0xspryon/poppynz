import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import {
  adjustHandler,
  adminListHandler,
  adminMemberHandler,
  redeemHandler,
  resolveHandler,
  summaryHandler
} from './points.handler';

/** Members: their balance, history and rewards; spending points on a reward. */
export const pointsRoute = new Hono<HonoEnv>()
  .get('/', (c) => summaryHandler(c))
  .post('/redemptions', (c) => redeemHandler(c));

/** Admins (`points: manage`): reward requests and balance adjustments. */
export const adminPointsRoute = new Hono<HonoEnv>()
  .get('/redemptions', (c) => adminListHandler(c))
  .get('/users/:userId', (c) => adminMemberHandler(c))
  .post('/redemptions/:id', (c) => resolveHandler(c))
  .post('/adjustments', (c) => adjustHandler(c));

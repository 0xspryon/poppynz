import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import { listPendingRatingsHandler, rateSessionHandler } from './ratings.handler';

export const ratingsRoute = new Hono<HonoEnv>()
  .get('/pending', (c) => listPendingRatingsHandler(c))
  .post('/', (c) => rateSessionHandler(c));

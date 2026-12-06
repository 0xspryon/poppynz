import { Hono } from 'hono';
import type { HonoEnv } from '../../../../app-env';
import { verifyCodeHandler } from './verify-code.handler';

export const verifyCodeRoute = new Hono<HonoEnv>().post('/verify-code', (c) =>
  verifyCodeHandler(c)
);

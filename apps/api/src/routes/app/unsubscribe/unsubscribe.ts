import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import { unsubscribeHandler } from './unsubscribe.handler';

export const unsubscribeRoute = new Hono<HonoEnv>().post('/:token', unsubscribeHandler);

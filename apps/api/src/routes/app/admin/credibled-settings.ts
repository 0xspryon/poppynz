import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import {
  getCredibledSettingsHandler,
  updateCredibledSettingsHandler
} from './credibled-settings.handler';

/** Credibled settings admins change on the fly (the administration fee). */
export const adminCredibledSettingsRoute = new Hono<HonoEnv>()
  .get('/', (c) => getCredibledSettingsHandler(c))
  .put('/', (c) => updateCredibledSettingsHandler(c));

import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import { resolveUiOrigin } from '@/api/lib/ui-origin';
import {
  applicantHandler,
  listOnboardingHandler,
  listOutreachHandler,
  logContactHandler,
  sendReminderHandler
} from './onboarding.handler';

export const adminOnboardingRoute = new Hono<HonoEnv>()
  .get('/', (c) => listOnboardingHandler(c))
  .get('/:userId', (c) => applicantHandler(c, c.req.param('userId')))
  .get('/:userId/outreach', (c) => listOutreachHandler(c, c.req.param('userId')))
  .post('/:userId/reminders', (c) =>
    sendReminderHandler(c, c.req.param('userId'), resolveUiOrigin(c.req.raw.headers))
  )
  .post('/:userId/contacts', (c) => logContactHandler(c, c.req.param('userId')));

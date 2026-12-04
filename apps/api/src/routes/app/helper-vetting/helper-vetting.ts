import { Hono } from 'hono';
import type { HonoEnv } from '@/api/app-env';
import {
  confirmInterviewHandler,
  getHelperVettingSettingsHandler,
  getMyVettingHandler,
  undoInterviewHandler,
  updateHelperVettingSettingsHandler
} from './helper-vetting.handler';

export const helperVettingRoute = new Hono<HonoEnv>()
  .get('/me', (c) => getMyVettingHandler(c))
  .get('/settings', (c) => getHelperVettingSettingsHandler(c))
  .put('/settings', (c) => updateHelperVettingSettingsHandler(c))
  .post('/:userId/interview', (c) => confirmInterviewHandler(c))
  .delete('/:userId/interview', (c) => undoInterviewHandler(c));

import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { asyncRoute } from '../middleware/error.js';
import * as notifications from '../services/notification.service.js';
import { ok } from '../utils/response.js';

const markReadSchema = z.object({
  ids: z.array(z.string().uuid()).optional(),
});

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth());

notificationsRouter.get(
  '/',
  asyncRoute(async (req, res) => ok(res, await notifications.list(req.user!.id))),
);

notificationsRouter.post(
  '/read',
  asyncRoute(async (req, res) => {
    const { ids } = markReadSchema.parse(req.body ?? {});
    return ok(res, await notifications.markRead(req.user!.id, ids));
  }),
);

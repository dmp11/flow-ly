import { Router } from 'express';
import {
  checklistCreateSchema,
  checklistUpdateSchema,
  commentSchema,
  createTaskSchema,
  updateTaskSchema,
} from '@flowly/shared';
import { prisma } from '../db.js';
import { requireAuth, requireColumnRole, requireTaskRole } from '../middleware/auth.js';
import { asyncRoute } from '../middleware/error.js';
import * as tasks from '../services/task.service.js';
import { ok } from '../utils/response.js';

export const tasksRouter = Router();

tasksRouter.use(requireAuth());

tasksRouter.post(
  '/',
  requireColumnRole('admin', 'editor'),
  asyncRoute(async (req, res) => {
    const input = createTaskSchema.parse(req.body);
    return ok(res, await tasks.create(req.user!.id, input), 201);
  }),
);

tasksRouter.patch(
  '/:id',
  requireTaskRole('admin', 'editor'),
  asyncRoute(async (req, res) => {
    const input = updateTaskSchema.parse(req.body);
    return ok(res, await tasks.update(req.user!.id, req.params.id, input));
  }),
);

tasksRouter.delete(
  '/:id',
  requireTaskRole('admin'),
  asyncRoute(async (req, res) => ok(res, await tasks.remove(req.user!.id, req.params.id))),
);

tasksRouter.get(
  '/:id',
  requireTaskRole(),
  asyncRoute(async (req, res) => ok(res, await tasks.get(req.params.id))),
);

tasksRouter.get(
  '/:id/history',
  requireTaskRole(),
  asyncRoute(async (req, res) => ok(res, await tasks.history(req.params.id))),
);

tasksRouter.get(
  '/:id/comments',
  requireTaskRole(),
  asyncRoute(async (req, res) => {
    const rows = await prisma.comment.findMany({
      where: { taskId: req.params.id },
      include: { author: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return ok(
      res,
      rows.map((row) => ({
        id: row.id,
        text: row.text,
        author: row.author,
        createdAt: row.createdAt.toISOString(),
      })),
    );
  }),
);

tasksRouter.post(
  '/:id/comments',
  requireTaskRole('admin', 'editor'),
  asyncRoute(async (req, res) => {
    const { text } = commentSchema.parse(req.body);
    return ok(res, await tasks.addComment(req.user!.id, req.params.id, text), 201);
  }),
);

tasksRouter.post(
  '/:id/checklist',
  requireTaskRole('admin', 'editor'),
  asyncRoute(async (req, res) => {
    const { text } = checklistCreateSchema.parse(req.body);
    return ok(res, await tasks.addChecklistItem(req.user!.id, req.params.id, text), 201);
  }),
);

tasksRouter.patch(
  '/:id/checklist/:itemId',
  requireTaskRole('admin', 'editor'),
  asyncRoute(async (req, res) => {
    const input = checklistUpdateSchema.parse(req.body);
    return ok(res, await tasks.updateChecklistItem(req.user!.id, req.params.id, req.params.itemId, input));
  }),
);

tasksRouter.delete(
  '/:id/checklist/:itemId',
  requireTaskRole('admin', 'editor'),
  asyncRoute(async (req, res) =>
    ok(res, await tasks.removeChecklistItem(req.user!.id, req.params.id, req.params.itemId)),
  ),
);

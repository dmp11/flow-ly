import { Router } from 'express';
import {
  createColumnSchema,
  reorderColumnsSchema,
  updateColumnSchema,
} from '@flowly/shared';
import { requireAuth, requireBoardRole, requireColumnRole } from '../middleware/auth.js';
import { asyncRoute } from '../middleware/error.js';
import * as boards from '../services/board.service.js';
import { ok } from '../utils/response.js';

export const columnsRouter = Router();

columnsRouter.use(requireAuth());

// :id в этом маршруте — boardId: передаём полный массив колонок в новом порядке.
columnsRouter.patch(
  '/:id/order',
  requireBoardRole('admin'),
  asyncRoute(async (req, res) => {
    const { ids } = reorderColumnsSchema.parse(req.body);
    return ok(res, await boards.reorderColumns(req.params.id, ids, req.user!.id));
  }),
);

columnsRouter.post(
  '/',
  requireBoardRole('admin'),
  asyncRoute(async (req, res) => {
    const { boardId, name } = createColumnSchema.parse(req.body);
    return ok(res, await boards.createColumn(boardId, name, req.user!.id), 201);
  }),
);

columnsRouter.patch(
  '/:id',
  requireColumnRole('admin'),
  asyncRoute(async (req, res) => {
    const { name } = updateColumnSchema.parse(req.body);
    return ok(res, await boards.updateColumn(req.params.id, name, req.user!.id));
  }),
);

columnsRouter.delete(
  '/:id',
  requireColumnRole('admin'),
  asyncRoute(async (req, res) => ok(res, await boards.deleteColumn(req.params.id, req.user!.id))),
);

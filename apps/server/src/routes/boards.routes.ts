import { Router } from 'express';
import { createBoardSchema, updateBoardSchema } from '@flowly/shared';
import { requireAuth, requireBoardRole, requireProjectRole } from '../middleware/auth.js';
import { asyncRoute } from '../middleware/error.js';
import * as boards from '../services/board.service.js';
import { ok } from '../utils/response.js';

export const boardsRouter = Router();

boardsRouter.use(requireAuth());

boardsRouter.get(
  '/:boardId',
  requireBoardRole(),
  asyncRoute(async (req, res) =>
    ok(res, await boards.getBoard(req.params.boardId, req.projectRole ?? 'viewer')),
  ),
);

boardsRouter.post(
  '/',
  requireProjectRole('admin'),
  asyncRoute(async (req, res) => {
    const { projectId, name } = createBoardSchema.parse(req.body);
    return ok(res, await boards.createBoard(projectId, name, req.user!.id), 201);
  }),
);

boardsRouter.patch(
  '/:boardId',
  requireBoardRole('admin'),
  asyncRoute(async (req, res) => {
    const { name } = updateBoardSchema.parse(req.body);
    return ok(res, await boards.updateBoard(req.params.boardId, name));
  }),
);

boardsRouter.delete(
  '/:boardId',
  requireBoardRole('admin'),
  asyncRoute(async (req, res) => ok(res, await boards.deleteBoard(req.params.boardId))),
);

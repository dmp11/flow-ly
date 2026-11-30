import { promises as fs } from 'node:fs';
import { Router } from 'express';
import {
  acceptInviteSchema,
  createProjectSchema,
  inviteSchema,
  removeMemberSchema,
  updateMemberRoleSchema,
  updateProjectSchema,
} from '@flowly/shared';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { requireAuth, requireProjectRole } from '../middleware/auth.js';
import { asyncRoute } from '../middleware/error.js';
import * as projects from '../services/project.service.js';
import { ok } from '../utils/response.js';

export const projectsRouter = Router();

projectsRouter.use(requireAuth());

projectsRouter.post(
  '/invites/accept',
  asyncRoute(async (req, res) => {
    const { token } = acceptInviteSchema.parse(req.body);
    return ok(res, await projects.acceptInvite(req.user!.id, token));
  }),
);

projectsRouter.get(
  '/',
  asyncRoute(async (req, res) => ok(res, await projects.listForUser(req.user!.id))),
);

projectsRouter.post(
  '/',
  asyncRoute(async (req, res) => {
    const { name } = createProjectSchema.parse(req.body);
    return ok(res, await projects.create(req.user!.id, name), 201);
  }),
);

projectsRouter.patch(
  '/:id',
  requireProjectRole('admin'),
  asyncRoute(async (req, res) => {
    const { name } = updateProjectSchema.parse(req.body);
    return ok(res, await projects.update(req.params.id, name ?? 'Проект без названия'));
  }),
);

projectsRouter.delete(
  '/:id',
  requireProjectRole('admin'),
  asyncRoute(async (req, res) => {
    const attachments = await prisma.attachment.findMany({
      where: { task: { column: { board: { projectId: req.params.id } } } },
      select: { taskId: true, storedName: true },
    });
    const result = await projects.remove(req.params.id);
    const directories = new Set(attachments.map((item) => item.taskId));
    await Promise.all(
      [...directories].map((taskId) =>
        fs.rm(`${env.UPLOAD_DIR}/${taskId}`, { recursive: true, force: true }).catch(() => undefined),
      ),
    );
    return ok(res, result);
  }),
);

projectsRouter.get(
  '/:id/members',
  requireProjectRole(),
  asyncRoute(async (req, res) => ok(res, await projects.members(req.params.id))),
);

projectsRouter.get(
  '/:id/boards',
  requireProjectRole(),
  asyncRoute(async (req, res) => {
    const boards = await prisma.board.findMany({
      where: { projectId: req.params.id },
      select: { id: true, name: true, projectId: true },
      orderBy: { createdAt: 'asc' },
    });
    return ok(res, boards);
  }),
);

projectsRouter.post(
  '/:id/invite',
  requireProjectRole('admin'),
  asyncRoute(async (req, res) => {
    const { expiresInDays } = inviteSchema.parse(req.body ?? {});
    return ok(res, await projects.createInvite(req.params.id, req.user!.id, expiresInDays));
  }),
);

projectsRouter.patch(
  '/:id/members/role',
  requireProjectRole('admin'),
  asyncRoute(async (req, res) => {
    const { userId, role } = { ...removeMemberSchema.parse(req.body), ...updateMemberRoleSchema.parse(req.body) };
    return ok(res, await projects.updateMemberRole(req.params.id, userId, role));
  }),
);

projectsRouter.delete(
  '/:id/members/:userId',
  requireProjectRole('admin'),
  asyncRoute(async (req, res) => {
    return ok(res, await projects.removeMember(req.params.id, req.params.userId));
  }),
);

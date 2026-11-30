import type { NextFunction, Request, Response } from 'express';
import type { Role } from '@flowly/shared';
import { prisma } from '../db.js';
import { forbidden, notFound, unauthorized } from '../errors.js';
import { verifyAccess } from '../utils/token.js';

export function extractToken(req: Request, allowQuery = false): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  if (allowQuery && typeof req.query.token === 'string') return req.query.token;
  return null;
}

export async function attachUser(req: Request, allowQuery = false): Promise<void> {
  const token = extractToken(req, allowQuery);
  if (!token) throw unauthorized();
  const payload = verifyAccess(token);
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true },
  });
  if (!user) throw unauthorized('Аккаунт не найден. Войдите заново');
  req.user = user;
}

export function requireAuth(allowQuery = false) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      await attachUser(req, allowQuery);
      next();
    } catch (error) {
      next(error);
    }
  };
}

async function roleForProject(userId: string, projectId: string) {
  const membership = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId } },
  });
  if (membership) {
    return { role: membership.role as Role, membershipId: membership.id };
  }
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true },
  });
  if (project?.ownerId === userId) return { role: 'admin' as Role, membershipId: null };
  return null;
}

function assertRole(role: Role, allowed: Role[]): void {
  if (allowed.length && !allowed.includes(role)) throw forbidden();
}

function projectIdFrom(req: Request): string | undefined {
  const params = req.params as Record<string, string | undefined>;
  return (
    params.projectId ??
    params.id ??
    (typeof req.body?.projectId === 'string' ? req.body.projectId : undefined) ??
    (typeof req.query.projectId === 'string' ? req.query.projectId : undefined)
  );
}

export function requireProjectRole(...allowed: Role[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw unauthorized();
      const projectId = projectIdFrom(req);
      if (!projectId) throw notFound('Проект не указан');
      const result = await roleForProject(req.user.id, projectId);
      if (!result) throw forbidden('Вы не участвуете в этом проекте');
      assertRole(result.role, allowed);
      req.projectId = projectId;
      req.projectRole = result.role;
      req.membershipId = result.membershipId ?? undefined;
      next();
    } catch (error) {
      next(error);
    }
  };
}

async function projectIdForBoard(boardId: string): Promise<string | null> {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    select: { projectId: true },
  });
  return board?.projectId ?? null;
}

export function requireBoardRole(...allowed: Role[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw unauthorized();
      const params = req.params as Record<string, string | undefined>;
      const boardId =
        params.boardId ??
        params.id ??
        (typeof req.body?.boardId === 'string' ? req.body.boardId : undefined);
      if (!boardId) throw notFound('Доска не указана');
      const projectId = await projectIdForBoard(boardId);
      if (!projectId) throw notFound('Доска не найдена');
      const result = await roleForProject(req.user.id, projectId);
      if (!result) throw forbidden('Вы не участвуете в этом проекте');
      assertRole(result.role, allowed);
      req.projectId = projectId;
      req.projectRole = result.role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

async function projectIdForColumn(columnId: string): Promise<string | null> {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
    select: { board: { select: { projectId: true } } },
  });
  return column?.board.projectId ?? null;
}

export function requireColumnRole(...allowed: Role[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw unauthorized();
      const params = req.params as Record<string, string | undefined>;
      const columnId =
        params.columnId ??
        params.id ??
        (typeof req.body?.columnId === 'string' ? req.body.columnId : undefined);
      if (!columnId) throw notFound('Колонка не указана');
      const projectId = await projectIdForColumn(columnId);
      if (!projectId) throw notFound('Колонка не найдена');
      const result = await roleForProject(req.user.id, projectId);
      if (!result) throw forbidden('Вы не участвуете в этом проекте');
      assertRole(result.role, allowed);
      req.projectId = projectId;
      req.projectRole = result.role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export async function projectIdForTask(taskId: string): Promise<string | null> {
  const task = await prisma.task.findUnique({
    where: { id: taskId },
    select: { column: { select: { board: { select: { projectId: true } } } } },
  });
  return task?.column.board.projectId ?? null;
}

export function requireTaskRole(...allowed: Role[]) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw unauthorized();
      const params = req.params as Record<string, string | undefined>;
      const taskId = params.taskId ?? params.id;
      if (!taskId) throw notFound('Задача не указана');
      const projectId = await projectIdForTask(taskId);
      if (!projectId) throw notFound('Задача не найдена');
      const result = await roleForProject(req.user.id, projectId);
      if (!result) throw forbidden('Вы не участвуете в этом проекте');
      assertRole(result.role, allowed);
      req.projectId = projectId;
      req.projectRole = result.role;
      next();
    } catch (error) {
      next(error);
    }
  };
}

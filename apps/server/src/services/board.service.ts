import type { BoardDTO, ColumnDTO, Role } from '@flowly/shared';
import { prisma } from '../db.js';
import { badRequest } from '../errors.js';
import { publish } from '../events.js';
import { logger } from '../logger.js';
import { toTaskDTO } from './task.service.js';

export async function getBoard(boardId: string, role: Role): Promise<BoardDTO> {
  const board = await prisma.board.findUnique({
    where: { id: boardId },
    include: {
      project: {
        select: {
          name: true,
          members: {
            include: { user: { select: { id: true, name: true, email: true } } },
            orderBy: { joinedAt: 'asc' },
          },
        },
      },
      columns: {
        orderBy: { order: 'asc' },
        include: {
          tasks: {
            orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
            include: {
              assignee: { select: { id: true, name: true } },
              watchers: { include: { user: { select: { id: true, name: true } } } },
              checklist: { orderBy: { order: 'asc' } },
              _count: { select: { comments: true, attachments: true } },
            },
          },
        },
      },
    },
  });
  if (!board) throw badRequest('Доска не найдена');

  return {
    id: board.id,
    name: board.name,
    projectId: board.projectId,
    projectName: board.project.name,
    role,
    members: board.project.members.map((member) => ({
      id: member.userId,
      name: member.user.name,
      email: member.user.email,
      role: member.role as Role,
    })),
    columns: board.columns.map(
      (column): ColumnDTO => ({
        id: column.id,
        name: column.name,
        order: column.order,
        boardId: column.boardId,
        tasks: column.tasks.map(toTaskDTO),
      }),
    ),
  };
}

export async function createBoard(
  projectId: string,
  name: string,
  userId: string,
): Promise<{ id: string; name: string; projectId: string }> {
  const board = await prisma.board.create({
    data: {
      name,
      projectId,
      columns: {
        create: [
          { name: 'Бэклог', order: 0 },
          { name: 'Очередь', order: 1 },
          { name: 'В работе', order: 2 },
          { name: 'Готово', order: 3 },
        ],
      },
    },
  });
  logger.info({ boardId: board.id, projectId, userId }, 'board created');
  return { id: board.id, name: board.name, projectId: board.projectId };
}

export async function updateBoard(boardId: string, name: string) {
  const board = await prisma.board.update({ where: { id: boardId }, data: { name } });
  return { id: board.id, name: board.name, projectId: board.projectId };
}

export async function deleteBoard(boardId: string): Promise<{ ok: true; projectId: string }> {
  const board = await prisma.board.findUniqueOrThrow({
    where: { id: boardId },
    select: { projectId: true },
  });
  await prisma.board.delete({ where: { id: boardId } });
  return { ok: true, projectId: board.projectId };
}

export async function createColumn(
  boardId: string,
  name: string,
  userId: string,
): Promise<ColumnDTO> {
  const max = await prisma.column.aggregate({
    where: { boardId },
    _max: { order: true },
  });
  const column = await prisma.column.create({
    data: { boardId, name, order: (max._max.order ?? -1) + 1 },
  });
  const project = await prisma.board.findUniqueOrThrow({
    where: { id: boardId },
    select: { projectId: true },
  });
  publish(project.projectId, 'column.updated', { boardId, action: 'created', columnId: column.id }, userId);
  return { id: column.id, name: column.name, order: column.order, boardId, tasks: [] };
}

export async function updateColumn(
  columnId: string,
  name: string,
  userId: string,
): Promise<ColumnDTO> {
  const column = await prisma.column.update({ where: { id: columnId }, data: { name } });
  const project = await projectIdForColumn(columnId);
  publish(project, 'column.updated', { boardId: column.boardId, action: 'renamed', columnId }, userId);
  return { id: column.id, name: column.name, order: column.order, boardId: column.boardId, tasks: [] };
}

async function projectIdForColumn(columnId: string): Promise<string> {
  const column = await prisma.column.findUniqueOrThrow({
    where: { id: columnId },
    select: { board: { select: { projectId: true } } },
  });
  return column.board.projectId;
}

export async function reorderColumns(
  boardId: string,
  ids: string[],
  userId: string,
): Promise<Array<{ id: string; order: number; name: string }>> {
  const columns = await prisma.column.findMany({
    where: { boardId },
    select: { id: true, name: true },
  });
  if (columns.length !== ids.length || columns.some((column) => !ids.includes(column.id))) {
    throw badRequest('Передайте все колонки доски в новом порядке');
  }
  await prisma.$transaction(
    ids.map((id, index) => prisma.column.update({ where: { id }, data: { order: index } })),
  );
  const project = await prisma.board.findUniqueOrThrow({
    where: { id: boardId },
    select: { projectId: true },
  });
  publish(project.projectId, 'column.updated', { boardId, action: 'reordered', ids }, userId);
  return ids.map((id, index) => ({
    id,
    order: index,
    name: columns.find((column) => column.id === id)!.name,
  }));
}

export async function deleteColumn(columnId: string, userId: string): Promise<{ ok: true; boardId: string }> {
  const column = await prisma.column.findUniqueOrThrow({
    where: { id: columnId },
    select: { boardId: true, board: { select: { projectId: true } } },
  });
  const count = await prisma.column.count({ where: { boardId: column.boardId } });
  if (count <= 1) throw badRequest('На доске должна остаться хотя бы одна колонка');
  const target = await prisma.column.findFirstOrThrow({
    where: { boardId: column.boardId, id: { not: columnId } },
    orderBy: { order: 'asc' },
    select: { id: true },
  });
  await prisma.$transaction(async (tx) => {
    const tasks = await tx.task.findMany({
      where: { columnId },
      orderBy: { order: 'asc' },
      select: { id: true },
    });
    const max = await tx.task.aggregate({ where: { columnId: target.id }, _max: { order: true } });
    let order = (max._max.order ?? -1) + 1;
    for (const task of tasks) {
      await tx.task.update({ where: { id: task.id }, data: { columnId: target.id, order } });
      order += 1;
    }
    await tx.column.delete({ where: { id: columnId } });
    const remaining = await tx.column.findMany({
      where: { boardId: column.boardId },
      orderBy: { order: 'asc' },
      select: { id: true },
    });
    for (let index = 0; index < remaining.length; index += 1) {
      await tx.column.update({ where: { id: remaining[index]!.id }, data: { order: index } });
    }
  });
  publish(
    column.board.projectId,
    'column.updated',
    { boardId: column.boardId, action: 'deleted', columnId },
    userId,
  );
  return { ok: true, boardId: column.boardId };
}

import { Prisma } from '@prisma/client';
import type {
  ChecklistItemDTO,
  CommentDTO,
  CreateTaskInput,
  HistoryDTO,
  TaskDTO,
  UpdateTaskInput,
} from '@flowly/shared';
import { prisma } from '../db.js';
import { badRequest } from '../errors.js';
import { publish } from '../events.js';
import { logger } from '../logger.js';
import {
  createNotification,
  mentionedMemberIds,
  notifyAssignee,
} from './notification.service.js';

export const taskInclude = {
  assignee: { select: { id: true, name: true } },
  watchers: { include: { user: { select: { id: true, name: true } } } },
  checklist: { orderBy: { order: 'asc' } },
  _count: { select: { comments: true, attachments: true } },
} as const;

type TaskWithRelations = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

export function toTaskDTO(task: TaskWithRelations): TaskDTO {
  const checklist: ChecklistItemDTO[] = task.checklist.map((item) => ({
    id: item.id,
    text: item.text,
    done: item.done,
    order: item.order,
  }));
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    priority: task.priority as TaskDTO['priority'],
    deadline: iso(task.deadline),
    order: task.order,
    columnId: task.columnId,
    assignee: task.assignee,
    watchers: task.watchers.map((watcher) => watcher.user),
    commentsCount: task._count.comments,
    attachmentsCount: task._count.attachments,
    checklist: {
      done: checklist.filter((item) => item.done).length,
      total: checklist.length,
      items: checklist,
    },
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  };
}

async function projectIdForColumn(columnId: string): Promise<string> {
  const column = await prisma.column.findUnique({
    where: { id: columnId },
    select: { board: { select: { projectId: true } } },
  });
  if (!column) throw badRequest('Колонка не найдена');
  return column.board.projectId;
}

async function assertProjectUsers(projectId: string, userIds: string[]): Promise<void> {
  const unique = [...new Set(userIds)];
  if (!unique.length) return;
  const count = await prisma.projectMember.count({
    where: { projectId, userId: { in: unique } },
  });
  if (count !== unique.length) throw badRequest('Исполнитель и наблюдатели должны быть участниками проекта');
}

async function getTaskOrThrow(taskId: string): Promise<TaskWithRelations> {
  const task = await prisma.task.findUnique({ where: { id: taskId }, include: taskInclude });
  if (!task) throw badRequest('Задача не найдена');
  return task;
}

export async function get(taskId: string): Promise<TaskDTO> {
  return toTaskDTO(await getTaskOrThrow(taskId));
}

function change(field: string, from: unknown, to: unknown) {
  return { field, from, to };
}

function changesToRecord(
  items: Array<{ field: string; from: unknown; to: unknown }>,
): Prisma.InputJsonValue {
  return Object.fromEntries(
    items.map((item) => [item.field, { from: item.from, to: item.to }]),
  ) as Prisma.InputJsonValue;
}

export async function create(
  userId: string,
  input: CreateTaskInput,
): Promise<{ task: TaskDTO; projectId: string }> {
  const projectId = await projectIdForColumn(input.columnId);
  await assertProjectUsers(
    projectId,
    [input.assigneeId, ...(input.watcherIds ?? [])].filter((value): value is string => !!value),
  );
  const max = await prisma.task.aggregate({
    where: { columnId: input.columnId },
    _max: { order: true },
  });

  const task = await prisma.$transaction(async (tx) => {
    const created = await tx.task.create({
      data: {
        title: input.title,
        description: input.description ?? null,
        priority: input.priority,
        deadline: input.deadline ? new Date(input.deadline) : null,
        order: (max._max.order ?? -1) + 1,
        columnId: input.columnId,
        assigneeId: input.assigneeId ?? null,
        watchers: {
          create: (input.watcherIds ?? []).map((watcherId) => ({ userId: watcherId })),
        },
      },
    });
    await tx.taskHistory.create({
      data: {
        taskId: created.id,
        userId,
        action: 'created',
        changes: changesToRecord([change('title', null, created.title)]),
      },
    });
    return tx.task.findUniqueOrThrow({ where: { id: created.id }, include: taskInclude });
  });

  const dto = toTaskDTO(task);
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { name: true },
  });
  await notifyAssignee(
    { id: task.id, title: task.title, assigneeId: input.assigneeId ?? null },
    projectId,
    project.name,
    userId,
  );
  publish(projectId, 'task.created', { task: dto }, userId);
  logger.info({ taskId: task.id, projectId, userId }, 'task created');
  return { task: dto, projectId };
}

export async function update(
  userId: string,
  taskId: string,
  input: UpdateTaskInput,
): Promise<{ task: TaskDTO; projectId: string; moved: boolean }> {
  const existing = await getTaskOrThrow(taskId);
  const projectId = await projectIdForColumn(existing.columnId);
  const targetColumnId = input.columnId ?? existing.columnId;

  if (targetColumnId !== existing.columnId) {
    const targetProjectId = await projectIdForColumn(targetColumnId);
    if (targetProjectId !== projectId) throw badRequest('Нельзя перенести задачу в другой проект');
  }
  await assertProjectUsers(
    projectId,
    [input.assigneeId, ...(input.watcherIds ?? [])].filter((value): value is string => !!value),
  );

  const changes: Array<{ field: string; from: unknown; to: unknown }> = [];
  if (input.title !== undefined && input.title !== existing.title) {
    changes.push(change('title', existing.title, input.title));
  }
  if (input.description !== undefined && input.description !== existing.description) {
    changes.push(change('description', existing.description, input.description));
  }
  if (input.priority !== undefined && input.priority !== existing.priority) {
    changes.push(change('priority', existing.priority, input.priority));
  }
  if (input.deadline !== undefined) {
    const next = input.deadline ? new Date(input.deadline).toISOString() : null;
    if (next !== iso(existing.deadline)) {
      changes.push(change('deadline', iso(existing.deadline), next));
    }
  }
  const nextAssigneeId = input.assigneeId === undefined ? existing.assigneeId : input.assigneeId;
  if (nextAssigneeId !== existing.assigneeId) {
    changes.push(change('assigneeId', existing.assigneeId, nextAssigneeId));
  }
  if (input.watcherIds !== undefined) {
    const previous = existing.watchers.map((watcher) => watcher.user.id).sort();
    const next = [...new Set(input.watcherIds)].sort();
    if (previous.join(',') !== next.join(',')) changes.push(change('watchers', previous, next));
  }
  const moved = targetColumnId !== existing.columnId;

  const updated = await prisma.$transaction(async (tx) => {
    if (moved) {
      const oldOthers = await tx.task.findMany({
        where: { columnId: existing.columnId, id: { not: taskId } },
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      for (let index = 0; index < oldOthers.length; index += 1) {
        await tx.task.update({ where: { id: oldOthers[index]!.id }, data: { order: index } });
      }
    }

    if (moved || input.order !== undefined) {
      const targetOthers = await tx.task.findMany({
        where: { columnId: targetColumnId, id: { not: taskId } },
        orderBy: [{ order: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      const requested = input.order ?? targetOthers.length;
      const insertAt = Math.max(0, Math.min(requested, targetOthers.length));
      const orderedIds = targetOthers.map((item) => item.id);
      orderedIds.splice(insertAt, 0, taskId);
      for (let index = 0; index < orderedIds.length; index += 1) {
        await tx.task.update({
          where: { id: orderedIds[index]! },
          data: {
            order: index,
            ...(orderedIds[index] === taskId ? { columnId: targetColumnId } : {}),
          },
        });
      }
      changes.push(
        moved
          ? change('columnId', existing.columnId, targetColumnId)
          : change('order', existing.order, insertAt),
      );
    }

    const data: Prisma.TaskUncheckedUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.description !== undefined) data.description = input.description;
    if (input.priority !== undefined) data.priority = input.priority;
    if (input.deadline !== undefined) {
      data.deadline = input.deadline ? new Date(input.deadline) : null;
    }
    if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId;
    const result = await tx.task.update({ where: { id: taskId }, data, include: taskInclude });

    if (input.watcherIds !== undefined) {
      await tx.taskWatcher.deleteMany({ where: { taskId } });
      if (input.watcherIds.length) {
        await tx.taskWatcher.createMany({
          data: [...new Set(input.watcherIds)].map((userIdToWatch) => ({ taskId, userId: userIdToWatch })),
        });
      }
    }

    await tx.taskHistory.create({
      data: {
        taskId,
        userId,
        action: moved ? 'moved' : 'updated',
        changes: changesToRecord(changes),
      },
    });
    return tx.task.findUniqueOrThrow({ where: { id: taskId }, include: taskInclude });
  });

  const dto = toTaskDTO(updated);
  if (nextAssigneeId && nextAssigneeId !== existing.assigneeId) {
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: { name: true },
    });
    await notifyAssignee(
      { id: dto.id, title: dto.title, assigneeId: nextAssigneeId },
      projectId,
      project.name,
      userId,
    );
  }
  publish(projectId, moved ? 'task.moved' : 'task.updated', { task: dto }, userId);
  logger.info({ taskId, projectId, moved }, 'task updated');
  return { task: dto, projectId, moved };
}

export async function remove(userId: string, taskId: string): Promise<{ taskId: string; projectId: string }> {
  const existing = await getTaskOrThrow(taskId);
  const projectId = await projectIdForColumn(existing.columnId);
  await prisma.$transaction(async (tx) => {
    await tx.task.delete({ where: { id: taskId } });
    const remaining = await tx.task.findMany({
      where: { columnId: existing.columnId },
      orderBy: [{ order: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    for (let index = 0; index < remaining.length; index += 1) {
      await tx.task.update({ where: { id: remaining[index]!.id }, data: { order: index } });
    }
  });
  publish(projectId, 'task.deleted', { taskId, columnId: existing.columnId }, userId);
  logger.info({ taskId, projectId }, 'task deleted');
  return { taskId, projectId };
}

export async function addComment(
  userId: string,
  taskId: string,
  text: string,
): Promise<{ comment: CommentDTO; projectId: string; task: TaskDTO }> {
  const task = await getTaskOrThrow(taskId);
  const projectId = await projectIdForColumn(task.columnId);
  const author = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true },
  });
  const comment = await prisma.$transaction(async (tx) => {
    const created = await tx.comment.create({
      data: { text, authorId: userId, taskId },
      include: { author: { select: { id: true, name: true } } },
    });
    await tx.taskHistory.create({
      data: {
        taskId,
        userId,
        action: 'commented',
        changes: changesToRecord([change('comment', null, text)]),
      },
    });
    return created;
  });
  const dto: CommentDTO = {
    id: comment.id,
    text: comment.text,
    author: comment.author,
    createdAt: comment.createdAt.toISOString(),
  };

  const members = await prisma.projectMember.findMany({
    where: { projectId },
    select: { userId: true, user: { select: { name: true } } },
  });
  const memberNames = members.map((member) => ({ userId: member.userId, name: member.user.name }));
  for (const mentionedUserId of mentionedMemberIds(text, memberNames)) {
    await createNotification({
      userId: mentionedUserId,
      projectId,
      taskId,
      type: 'mention',
      text: `${author.name} упомянул(а) вас в «${task.title}»`,
      payload: { taskTitle: task.title, comment: text },
      actorId: userId,
    });
  }

  const updatedTask = toTaskDTO(await getTaskOrThrow(taskId));
  publish(projectId, 'comment.added', { taskId, comment: dto, task: updatedTask }, userId);
  return { comment: dto, projectId, task: updatedTask };
}

export async function history(taskId: string): Promise<HistoryDTO[]> {
  const rows = await prisma.taskHistory.findMany({
    where: { taskId },
    include: { user: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return rows.map((row) => ({
    id: row.id,
    action: row.action as HistoryDTO['action'],
    changes: (row.changes as HistoryDTO['changes']) ?? null,
    user: row.user,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function addChecklistItem(userId: string, taskId: string, text: string): Promise<TaskDTO> {
  const task = await getTaskOrThrow(taskId);
  const projectId = await projectIdForColumn(task.columnId);
  const max = await prisma.checklistItem.aggregate({
    where: { taskId },
    _max: { order: true },
  });
  await prisma.$transaction([
    prisma.checklistItem.create({
      data: { taskId, text, order: (max._max.order ?? -1) + 1 },
    }),
    prisma.taskHistory.create({
      data: {
        taskId,
        userId,
        action: 'updated',
        changes: changesToRecord([change('checklist', null, text)]),
      },
    }),
  ]);
  const dto = toTaskDTO(await getTaskOrThrow(taskId));
  publish(projectId, 'task.updated', { task: dto }, userId);
  return dto;
}

export async function updateChecklistItem(
  userId: string,
  taskId: string,
  itemId: string,
  input: { text?: string; done?: boolean },
): Promise<TaskDTO> {
  const task = await getTaskOrThrow(taskId);
  const projectId = await projectIdForColumn(task.columnId);
  const item = await prisma.checklistItem.findFirst({ where: { id: itemId, taskId } });
  if (!item) throw badRequest('Пункт чек-листа не найден');
  await prisma.$transaction([
    prisma.checklistItem.update({
      where: { id: itemId },
      data: {
        ...(input.text !== undefined ? { text: input.text } : {}),
        ...(input.done !== undefined ? { done: input.done } : {}),
      },
    }),
    prisma.taskHistory.create({
      data: {
        taskId,
        userId,
        action: 'updated',
        changes: changesToRecord([change('checklist', { text: item.text, done: item.done }, { text: input.text ?? item.text, done: input.done ?? item.done })]),
      },
    }),
  ]);
  const dto = toTaskDTO(await getTaskOrThrow(taskId));
  publish(projectId, 'task.updated', { task: dto }, userId);
  return dto;
}

export async function removeChecklistItem(
  userId: string,
  taskId: string,
  itemId: string,
): Promise<TaskDTO> {
  const task = await getTaskOrThrow(taskId);
  const projectId = await projectIdForColumn(task.columnId);
  const item = await prisma.checklistItem.findFirst({ where: { id: itemId, taskId } });
  if (!item) throw badRequest('Пункт чек-листа не найден');
  await prisma.checklistItem.delete({ where: { id: itemId } });
  const remaining = await prisma.checklistItem.findMany({
    where: { taskId },
    orderBy: { order: 'asc' },
    select: { id: true },
  });
  await prisma.$transaction(
    remaining.map((row, index) =>
      prisma.checklistItem.update({ where: { id: row.id }, data: { order: index } }),
    ),
  );
  const dto = toTaskDTO(await getTaskOrThrow(taskId));
  publish(projectId, 'task.updated', { task: dto }, userId);
  return dto;
}

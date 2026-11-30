import { Prisma } from '@prisma/client';
import type { NotificationDTO } from '@flowly/shared';
import { prisma } from '../db.js';
import { publish } from '../events.js';

interface CreateNotificationInput {
  userId: string;
  projectId: string;
  taskId?: string | null;
  type: 'mention' | 'assignment' | 'deadline';
  text: string;
  payload?: Record<string, unknown>;
  actorId?: string | null;
}

export async function createNotification(input: CreateNotificationInput): Promise<string | null> {
  if (input.userId === input.actorId) return null;
  if (input.type === 'deadline' && input.taskId) {
    const recent = await prisma.notification.findFirst({
      where: {
        userId: input.userId,
        taskId: input.taskId,
        type: 'deadline',
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
      select: { id: true },
    });
    if (recent) return null;
  }
  const notification = await prisma.notification.create({
    data: {
      userId: input.userId,
      projectId: input.projectId,
      taskId: input.taskId ?? null,
      type: input.type,
      text: input.text,
      payload: (input.payload ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
  publish(
    input.projectId,
    'notification.created',
    { userId: input.userId, notificationId: notification.id },
    input.actorId ?? null,
  );
  return notification.id;
}

/** Упоминания для MVP: ищем @имя среди участников проекта, без подсветки в тексте. */
export function mentionedMemberIds(
  text: string,
  members: Array<{ userId: string; name: string }>,
): string[] {
  const tokens = [...text.matchAll(/@([\p{L}\p{N}_-]+)/gu)].map((match) =>
    match[1]!.toLocaleLowerCase('ru'),
  );
  if (!tokens.length) return [];
  const ids = new Set<string>();
  for (const member of members) {
    const name = member.name.toLocaleLowerCase('ru');
    if (tokens.some((token) => name.startsWith(token) || name.split(/\s+/).includes(token))) {
      ids.add(member.userId);
    }
  }
  return [...ids];
}

export async function notifyAssignee(
  task: { id: string; title: string; assigneeId: string | null },
  projectId: string,
  projectName: string,
  actorId: string,
): Promise<void> {
  if (!task.assigneeId) return;
  await createNotification({
    userId: task.assigneeId,
    projectId,
    taskId: task.id,
    type: 'assignment',
    text: `Вас назначили: «${task.title}» · ${projectName}`,
    payload: { taskTitle: task.title, projectName },
    actorId,
  });
}

/** Раз в час проверяем дедлайны «за 24 часа» — MVP без внешней очереди. */
export async function checkDeadlines(): Promise<void> {
  const now = new Date();
  const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tasks = await prisma.task.findMany({
    where: { deadline: { gte: now, lte: soon } },
    select: {
      id: true,
      title: true,
      deadline: true,
      column: { select: { board: { select: { projectId: true, name: true, project: { select: { name: true } } } } } },
      assigneeId: true,
      watchers: { select: { userId: true } },
    },
  });
  const recipients = new Map<string, { projectId: string; text: string; taskId: string }>();
  for (const task of tasks) {
    const board = task.column.board;
    const text = `Дедлайн завтра: «${task.title}» · ${board.project.name}`;
    const userIds = new Set<string>([
      ...(task.assigneeId ? [task.assigneeId] : []),
      ...task.watchers.map((watcher) => watcher.userId),
    ]);
    for (const userId of userIds) {
      recipients.set(userId, {
        projectId: board.projectId,
        text,
        taskId: task.id,
      });
    }
  }
  for (const [userId, data] of recipients) {
    await createNotification({
      userId,
      projectId: data.projectId,
      taskId: data.taskId,
      type: 'deadline',
      text: data.text,
    });
  }
}

export async function list(userId: string): Promise<NotificationDTO[]> {
  const rows = await prisma.notification.findMany({
    where: { userId },
    include: {
      task: { select: { title: true } },
      project: { select: { name: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  return rows.map((row) => ({
    id: row.id,
    type: row.type as NotificationDTO['type'],
    taskId: row.taskId,
    taskTitle: row.task?.title ?? null,
    projectId: row.projectId,
    projectName: row.project?.name ?? null,
    text: row.text,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function markRead(userId: string, ids?: string[]): Promise<{ ok: true }> {
  await prisma.notification.updateMany({
    where: {
      userId,
      readAt: null,
      ...(ids?.length ? { id: { in: ids } } : {}),
    },
    data: { readAt: new Date() },
  });
  return { ok: true };
}

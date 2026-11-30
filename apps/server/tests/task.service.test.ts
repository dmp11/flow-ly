import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => {
  const task = {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findMany: vi.fn(),
    aggregate: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  const notification = { create: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() };
  const comment = { create: vi.fn() };
  const column = { findUnique: vi.fn(), findMany: vi.fn(), count: vi.fn() };
  return {
    task,
    notification,
    comment,
    column,
    project: { findUnique: vi.fn(), findUniqueOrThrow: vi.fn() },
    projectMember: { findMany: vi.fn(), count: vi.fn() },
    user: { findUniqueOrThrow: vi.fn() },
    taskHistory: { create: vi.fn() },
    taskWatcher: { deleteMany: vi.fn(), createMany: vi.fn() },
    checklistItem: { aggregate: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(),
  };
});

vi.mock('../src/db.js', () => ({ prisma: prismaMock }));
vi.mock('../src/events.js', () => ({ publish: vi.fn() }));
vi.mock('../src/logger.js', () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('../src/services/notification.service.js', () => ({
  createNotification: vi.fn().mockResolvedValue('n1'),
  mentionedMemberIds: vi.fn(() => []),
  notifyAssignee: vi.fn(),
  checkDeadlines: vi.fn(),
  list: vi.fn(),
  markRead: vi.fn(),
}));

const tasks = await import('../src/services/task.service.js');
const notifications = await import('../src/services/notification.service.js');

const userId = '11111111-1111-4111-8111-111111111111';
const projectId = '22222222-2222-4222-8222-222222222222';
const columnId = '33333333-3333-4333-8333-333333333333';

function makeTask(overrides: Record<string, unknown> = {}) {
  return {
    id: 'task-1',
    title: 'Собрать лендинг',
    description: null,
    priority: 'medium',
    deadline: null,
    order: 2,
    columnId,
    assigneeId: null,
    assignee: null,
    watchers: [],
    checklist: [],
    _count: { comments: 0, attachments: 0 },
    createdAt: new Date('2026-11-30T10:00:00.000Z'),
    updatedAt: new Date('2026-11-30T10:00:00.000Z'),
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.$transaction.mockImplementation(async (argument: unknown) => {
    if (typeof argument === 'function') return (argument as (tx: unknown) => unknown)(prismaMock);
    return Promise.all(argument as Promise<unknown>[]);
  });
  prismaMock.column.findUnique.mockResolvedValue({ board: { projectId } });
  prismaMock.projectMember.count.mockResolvedValue(1);
  prismaMock.project.findUniqueOrThrow.mockResolvedValue({ name: 'Проект' });
  prismaMock.user.findUniqueOrThrow.mockResolvedValue({ name: 'Анна' });
  prismaMock.taskHistory.create.mockResolvedValue({});
});

describe('task.service.create', () => {
  it('ставит задачу в конец колонки и пишет историю', async () => {
    prismaMock.task.aggregate.mockResolvedValue({ _max: { order: 3 } });
    prismaMock.task.create.mockResolvedValue(makeTask({ order: 4 }));
    prismaMock.task.findUnique.mockResolvedValue(makeTask({ order: 4 }));
    prismaMock.task.findUniqueOrThrow.mockResolvedValue(makeTask({ order: 4 }));

    const result = await tasks.create(userId, { columnId, title: 'Собрать лендинг', priority: 'medium' });

    expect(prismaMock.task.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ order: 4 }) }),
    );
    expect(prismaMock.taskHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'created' }) }),
    );
    expect(result.task.order).toBe(4);
  });
});

describe('task.service.update', () => {
  beforeEach(() => {
    prismaMock.task.findUnique.mockResolvedValue(makeTask());
    prismaMock.task.findUniqueOrThrow.mockResolvedValue(makeTask());
  });

  it('переставляет задачи в рамках колонки', async () => {
    prismaMock.task.findMany.mockResolvedValue([{ id: 'task-2' }, { id: 'task-3' }]);
    prismaMock.task.update.mockImplementation(async ({ where }) => ({ ...makeTask(), id: where.id }));

    const result = await tasks.update(userId, 'task-1', { order: 0 });
    const updates = prismaMock.task.update.mock.calls.map((call) => call[0]);
    expect(updates[0]).toMatchObject({ where: { id: 'task-1' }, data: { order: 0 } });
    expect(updates[1]).toMatchObject({ where: { id: 'task-2' }, data: { order: 1 } });
    expect(result.moved).toBe(false);
    expect(prismaMock.taskHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'updated' }) }),
    );
  });

  it('переносит задачу в другую колонку и пере нумеровывает обе', async () => {
    const targetColumnId = '44444444-4444-4444-8444-444444444444';
    prismaMock.task.findMany
      .mockResolvedValueOnce([{ id: 'task-2' }])
      .mockResolvedValueOnce([{ id: 'task-9' }]);
    prismaMock.task.update.mockImplementation(async ({ where }) => ({ ...makeTask(), id: where.id }));

    const result = await tasks.update(userId, 'task-1', { columnId: targetColumnId, order: 0 });
    expect(result.moved).toBe(true);
    const updates = prismaMock.task.update.mock.calls.map((call) => call[0]);
    expect(updates.some((update) => update.data?.columnId === targetColumnId)).toBe(true);
    expect(prismaMock.taskHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'moved' }) }),
    );
  });

  it('не переносит задачу в другую колонку другого проекта', async () => {
    prismaMock.column.findUnique.mockResolvedValueOnce({ board: { projectId } });
    prismaMock.column.findUnique.mockResolvedValueOnce({ board: { projectId: 'other-project' } });
    await expect(
      tasks.update(userId, 'task-1', { columnId: '44444444-4444-4444-8444-444444444444' }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('task.service.remove', () => {
  it('удаляет задачу и уплотняет порядок', async () => {
    prismaMock.task.findUnique.mockResolvedValue(makeTask());
    prismaMock.task.delete.mockResolvedValue({});
    prismaMock.task.findMany.mockResolvedValue([{ id: 'task-2' }]);
    prismaMock.task.update.mockResolvedValue({});
    const result = await tasks.remove(userId, 'task-1');
    expect(result).toEqual({ taskId: 'task-1', projectId });
    expect(prismaMock.task.update).toHaveBeenCalledWith({
      where: { id: 'task-2' },
      data: { order: 0 },
    });
  });
});

describe('task.service.addComment', () => {
  it('создаёт комментарий и уведомляет по @имя', async () => {
    prismaMock.task.findUnique.mockResolvedValue(makeTask());
    prismaMock.task.findUniqueOrThrow.mockResolvedValue(makeTask({ _count: { comments: 1, attachments: 0 } }));
    prismaMock.comment.create.mockResolvedValue({
      id: 'c1',
      text: '@Анна посмотри',
      author: { id: userId, name: 'Анна' },
      createdAt: new Date(),
    });
    prismaMock.projectMember.findMany.mockResolvedValue([{ userId, name: 'Анна' }]);
    vi.mocked(notifications.mentionedMemberIds).mockReturnValue([userId]);

    const result = await tasks.addComment(userId, 'task-1', '@Анна посмотри');
    expect(result.comment.text).toBe('@Анна посмотри');
    expect(prismaMock.taskHistory.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ action: 'commented' }) }),
    );
    expect(notifications.createNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'mention' }),
    );
  });
});

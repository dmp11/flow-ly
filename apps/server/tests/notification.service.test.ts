import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  notification: {
    findFirst: vi.fn(),
    create: vi.fn(),
    findMany: vi.fn(),
    updateMany: vi.fn(),
  },
  task: { findMany: vi.fn() },
}));

vi.mock('../src/db.js', () => ({ prisma: prismaMock }));
vi.mock('../src/events.js', () => ({ publish: vi.fn() }));
vi.mock('../src/logger.js', () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const {
  createNotification,
  mentionedMemberIds,
  list,
  markRead,
  checkDeadlines,
} = await import('../src/services/notification.service.js');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('mentionedMemberIds', () => {
  it('находит участников по @имя и не повторяет их', () => {
    const ids = mentionedMemberIds('@Анна и @Дмитрий, посмотрите', [
      { userId: 'u1', name: 'Анна Морозова' },
      { userId: 'u2', name: 'Дмитрий Соколов' },
      { userId: 'u3', name: 'Олег' },
    ]);
    expect(ids).toEqual(['u1', 'u2']);
  });
});

describe('уведомления', () => {
  it('не создаёт уведомление автору события', async () => {
    const result = await createNotification({
      userId: 'u1',
      projectId: 'p1',
      type: 'mention',
      text: 'тест',
      actorId: 'u1',
    });
    expect(result).toBeNull();
    expect(prismaMock.notification.create).not.toHaveBeenCalled();
  });

  it('не дублирует дедлайн-уведомление в течение суток', async () => {
    prismaMock.notification.findFirst.mockResolvedValue({ id: 'old' });
    const result = await createNotification({
      userId: 'u1',
      projectId: 'p1',
      taskId: 't1',
      type: 'deadline',
      text: 'дедлайн завтра',
    });
    expect(result).toBeNull();
    expect(prismaMock.notification.create).not.toHaveBeenCalled();
  });

  it('создаёт уведомление и публикует событие', async () => {
    prismaMock.notification.findFirst.mockResolvedValue(null);
    prismaMock.notification.create.mockResolvedValue({ id: 'n1' });
    const result = await createNotification({
      userId: 'u2',
      projectId: 'p1',
      taskId: 't1',
      type: 'assignment',
      text: 'вас назначили',
      actorId: 'u1',
    });
    expect(result).toBe('n1');
    expect(prismaMock.notification.create).toHaveBeenCalledTimes(1);
  });

  it('проверяет дедлайны и рассылает исполнителям и наблюдателям', async () => {
    prismaMock.notification.findFirst.mockResolvedValue(null);
    prismaMock.notification.create.mockResolvedValue({ id: 'n1' });
    prismaMock.task.findMany.mockResolvedValue([
      {
        id: 't1',
        title: 'Задача',
        deadline: new Date(),
        assigneeId: 'u1',
        watchers: [{ userId: 'u2' }],
        column: {
          board: {
            projectId: 'p1',
            name: 'Доска',
            project: { name: 'Проект' },
          },
        },
      },
    ]);
    await checkDeadlines();
    expect(prismaMock.notification.create).toHaveBeenCalledTimes(2);
  });

  it('возвращает уведомления с названиями задачи и проекта', async () => {
    prismaMock.notification.findMany.mockResolvedValue([
      {
        id: 'n1',
        type: 'mention',
        taskId: 't1',
        projectId: 'p1',
        text: 'текст',
        readAt: null,
        createdAt: new Date('2026-11-30T10:00:00.000Z'),
        task: { title: 'Задача' },
        project: { name: 'Проект' },
      },
    ]);
    const result = await list('u1');
    expect(result[0]).toMatchObject({
      taskTitle: 'Задача',
      projectName: 'Проект',
      readAt: null,
    });
  });

  it('отмечает прочитанными выбранные уведомления', async () => {
    prismaMock.notification.updateMany.mockResolvedValue({ count: 1 });
    const result = await markRead('u1', ['n1']);
    expect(result).toEqual({ ok: true });
    expect(prismaMock.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: { in: ['n1'] } }) }),
    );
  });
});

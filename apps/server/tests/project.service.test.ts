import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashToken } from '../src/utils/token.js';

const prismaMock = vi.hoisted(() => ({
  project: {
    create: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  projectMember: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    upsert: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  invitation: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
  },
}));

vi.mock('../src/db.js', () => ({ prisma: prismaMock }));
vi.mock('../src/logger.js', () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const projects = await import('../src/services/project.service.js');

const userId = '11111111-1111-4111-8111-111111111111';
const projectId = '22222222-2222-4222-8222-222222222222';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('project.service', () => {
  it('создаёт проект с доской и четырьмя колонками', async () => {
    prismaMock.project.create.mockResolvedValue({
      id: projectId,
      name: 'Проект',
      ownerId: userId,
      createdAt: new Date(),
      boards: [{ id: 'b1', name: 'Основная' }],
      _count: { members: 1 },
    });
    const result = await projects.create(userId, 'Проект');
    expect(result.role).toBe('admin');
    const data = prismaMock.project.create.mock.calls[0]![0].data;
    expect(data.members.create).toMatchObject({ userId, role: 'admin' });
    expect(data.boards.create.columns.create).toHaveLength(4);
    expect(data.boards.create.columns.create[0].name).toBe('Бэклог');
  });

  it('создаёт приглашение и принимает его как редактор', async () => {
    prismaMock.invitation.create.mockResolvedValue({ id: 'i1' });
    const invite = await projects.createInvite(projectId, userId, 7);
    expect(invite.token.length).toBeGreaterThan(20);
    expect(prismaMock.invitation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tokenHash: hashToken(invite.token) }),
      }),
    );

    prismaMock.invitation.findUnique.mockResolvedValue({
      id: 'i1',
      tokenHash: hashToken(invite.token),
      projectId,
      createdById: userId,
      role: 'editor',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
      project: { id: projectId, name: 'Проект' },
    });
    prismaMock.project.findUniqueOrThrow.mockResolvedValue({ ownerId: 'other-user', name: 'Проект' });
    prismaMock.projectMember.upsert.mockResolvedValue({});
    prismaMock.invitation.update.mockResolvedValue({});

    const accepted = await projects.acceptInvite(userId, invite.token);
    expect(accepted).toMatchObject({ projectId, role: 'editor' });
  });

  it('не даёт сменить роль владельца', async () => {
    prismaMock.project.findUniqueOrThrow.mockResolvedValue({ ownerId: userId });
    await expect(projects.updateMemberRole(projectId, userId, 'viewer')).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('запрещает удалить последнего администратора', async () => {
    prismaMock.project.findUniqueOrThrow.mockResolvedValue({ ownerId: 'other-user' });
    prismaMock.projectMember.findUnique.mockResolvedValue({ id: 'm1', role: 'admin' });
    prismaMock.projectMember.count.mockResolvedValue(1);
    await expect(projects.updateMemberRole(projectId, userId, 'viewer')).rejects.toMatchObject({
      statusCode: 409,
    });
  });
});

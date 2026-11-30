import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { verifyAccess } from '../src/utils/token.js';

const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  refreshToken: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  $transaction: vi.fn(),
}));

vi.mock('../src/db.js', () => ({ prisma: prismaMock }));
vi.mock('../src/logger.js', () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const auth = await import('../src/services/auth.service.js');

const fakeUser = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'anna@example.com',
  name: 'Анна',
  createdAt: new Date('2026-11-30T10:00:00.000Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.user.findUniqueOrThrow.mockResolvedValue({ ...fakeUser, password: 'hash' });
});

describe('auth.service', () => {
  it('регистрирует пользователя и выдаёт токены', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockImplementation(async ({ data }) => ({
      ...fakeUser,
      password: data.password,
    }));
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'r1' });

    const result = await auth.register({
      email: fakeUser.email,
      password: 'password123',
      name: 'Анна',
    });

    expect(result.user.email).toBe(fakeUser.email);
    expect(verifyAccess(result.accessToken).sub).toBe(fakeUser.id);
    expect(await bcrypt.compare('password123', prismaMock.user.create.mock.calls[0]![0].data.password)).toBe(true);
    expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('не допускает повторного email', async () => {
    prismaMock.user.findUnique.mockResolvedValue(fakeUser);
    await expect(
      auth.register({ email: fakeUser.email, password: 'password123', name: 'Анна' }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('проверяет пароль при входе', async () => {
    const password = await bcrypt.hash('password123', 10);
    prismaMock.user.findUnique.mockResolvedValue({ ...fakeUser, password });
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'r1' });
    const result = await auth.login({ email: fakeUser.email, password: 'password123' });
    expect(result.user.id).toBe(fakeUser.id);
    await expect(
      auth.login({ email: fakeUser.email, password: 'wrong-password' }),
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('ротирует refresh-токен и инвалидирует старый', async () => {
    const oldToken = (await import('../src/utils/token.js')).signRefresh(fakeUser.id).token;
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'r1',
      userId: fakeUser.id,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    });
    prismaMock.refreshToken.update.mockResolvedValue({});
    prismaMock.user.findUnique.mockResolvedValue(fakeUser);
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'r2' });

    const result = await auth.refresh(oldToken);
    expect(result.refreshToken).not.toBe(oldToken);
    expect(prismaMock.refreshToken.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { revokedAt: expect.any(Date) } }),
    );
  });

  it('выход гасит refresh-токен', async () => {
    prismaMock.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    expect(await auth.logout('some-token')).toEqual({ ok: true });
    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledTimes(1);
  });

  it('восстановление пароля обновляет хеш и отзыва сессии', async () => {
    const token = (await import('../src/utils/token.js')).signReset(fakeUser.id);
    prismaMock.user.findUnique.mockResolvedValue(fakeUser);
    prismaMock.$transaction.mockImplementation(async (operations) => Promise.all(operations));
    prismaMock.user.update.mockResolvedValue({});
    prismaMock.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    expect(await auth.resetPassword(token, 'newpassword')).toEqual({ ok: true });
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { password: expect.any(String) },
      }),
    );
  });
});

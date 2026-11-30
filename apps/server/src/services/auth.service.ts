import bcrypt from 'bcryptjs';
import type { AuthResult, LoginInput, RegisterInput } from '@flowly/shared';
import { prisma } from '../db.js';
import { badRequest, conflict, unauthorized } from '../errors.js';
import { logger } from '../logger.js';
import { env } from '../env.js';
import {
  hashToken,
  signAccess,
  signRefresh,
  signReset,
  verifyReset,
  verifyRefresh,
} from '../utils/token.js';

const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function toAuthUser(user: { id: string; email: string; name: string; createdAt: Date }) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt.toISOString(),
  };
}

async function issueTokens(userId: string, email: string): Promise<AuthResult> {
  const accessToken = signAccess({ id: userId, email });
  const { token: refreshToken } = signRefresh(userId);
  await prisma.refreshToken.create({
    data: {
      tokenHash: hashToken(refreshToken),
      userId,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return { accessToken, refreshToken, user: toAuthUser(user) };
}

export async function register(input: RegisterInput): Promise<AuthResult> {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw conflict('Этот email уже занят. Войдите или восстановите пароль');
  const password = await bcrypt.hash(input.password, 10);
  const user = await prisma.user.create({
    data: { email: input.email, password, name: input.name },
  });
  logger.info({ userId: user.id, email: user.email }, 'user registered');
  return issueTokens(user.id, user.email);
}

export async function login(input: LoginInput): Promise<AuthResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) throw unauthorized('Не нашли такую пару email и пароля');
  const valid = await bcrypt.compare(input.password, user.password);
  if (!valid) throw unauthorized('Не нашли такую пару email и пароля');
  logger.info({ userId: user.id }, 'user logged in');
  return issueTokens(user.id, user.email);
}

export async function refresh(refreshToken?: string): Promise<AuthResult> {
  if (!refreshToken) throw unauthorized('Нужен refresh-токен');
  const payload = verifyRefresh(refreshToken);
  const tokenHash = hashToken(refreshToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw unauthorized('Сессия закончилась. Войдите заново');
  }
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) throw unauthorized('Аккаунт не найден');

  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });
  return issueTokens(user.id, user.email);
}

export async function logout(refreshToken?: string): Promise<{ ok: true }> {
  if (refreshToken) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: hashToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  return { ok: true };
}

export async function forgotPassword(email: string): Promise<{ ok: true }> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (user) {
    const token = signReset(user.id);
    const link = `${env.APP_URL.replace(/\/$/, '')}/reset-password?token=${token}`;
    logger.info({ userId: user.id, link }, 'password reset link (dev: отправка письма не настроена)');
  }
  // Отдаём одинаковый ответ, чтобы не раскрывать وجود аккаунта.
  return { ok: true };
}

export async function resetPassword(token: string, password: string): Promise<{ ok: true }> {
  const payload = verifyReset(token);
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user) throw badRequest('Ссылка недействительна');
  const hashed = await bcrypt.hash(password, 10);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { password: hashed } }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  logger.info({ userId: user.id }, 'password reset');
  return { ok: true };
}

export async function getMe(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return toAuthUser(user);
}

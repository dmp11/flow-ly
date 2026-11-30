import { randomBytes } from 'node:crypto';
import type { Role } from '@flowly/shared';
import { prisma } from '../db.js';
import { badRequest, conflict, forbidden, notFound } from '../errors.js';
import { env } from '../env.js';
import { logger } from '../logger.js';
import { hashToken } from '../utils/token.js';
import type { MemberDTO, ProjectDTO } from '@flowly/shared';

const DEFAULT_COLUMNS = [
  { name: 'Бэклог', order: 0 },
  { name: 'Очередь', order: 1 },
  { name: 'В работе', order: 2 },
  { name: 'Готово', order: 3 },
];

export async function listForUser(userId: string): Promise<ProjectDTO[]> {
  const memberships = await prisma.projectMember.findMany({
    where: { userId },
    include: {
      project: {
        include: {
          boards: { select: { id: true, name: true }, orderBy: { createdAt: 'asc' } },
          _count: { select: { members: true } },
        },
      },
    },
    orderBy: { joinedAt: 'asc' },
  });
  const owned = await prisma.project.findMany({
    where: { ownerId: userId },
    include: {
      boards: { select: { id: true, name: true }, orderBy: { createdAt: 'asc' } },
      _count: { select: { members: true } },
    },
  });

  const seen = new Set<string>();
  const result: ProjectDTO[] = [];
  for (const ownedProject of owned) {
    seen.add(ownedProject.id);
    result.push({
      id: ownedProject.id,
      name: ownedProject.name,
      ownerId: ownedProject.ownerId,
      role: 'admin',
      memberCount: ownedProject._count.members,
      createdAt: ownedProject.createdAt.toISOString(),
      boards: ownedProject.boards,
    });
  }
  for (const membership of memberships) {
    if (seen.has(membership.projectId)) continue;
    result.push({
      id: membership.project.id,
      name: membership.project.name,
      ownerId: membership.project.ownerId,
      role: membership.role as Role,
      memberCount: membership.project._count.members,
      createdAt: membership.project.createdAt.toISOString(),
      boards: membership.project.boards,
    });
  }
  return result;
}

export async function create(userId: string, name: string): Promise<ProjectDTO> {
  const project = await prisma.project.create({
    data: {
      name,
      ownerId: userId,
      members: { create: { userId, role: 'admin' } },
      boards: {
        create: {
          name: 'Основная',
          columns: { create: DEFAULT_COLUMNS },
        },
      },
    },
    include: {
      boards: { select: { id: true, name: true } },
      _count: { select: { members: true } },
    },
  });
  logger.info({ projectId: project.id, userId }, 'project created with default board');
  return {
    id: project.id,
    name: project.name,
    ownerId: project.ownerId,
    role: 'admin',
    memberCount: project._count.members,
    createdAt: project.createdAt.toISOString(),
    boards: project.boards,
  };
}

export async function update(projectId: string, name: string): Promise<ProjectDTO> {
  const project = await prisma.project.update({
    where: { id: projectId },
    data: { name },
    include: {
      boards: { select: { id: true, name: true } },
      _count: { select: { members: true } },
    },
  });
  return {
    id: project.id,
    name: project.name,
    ownerId: project.ownerId,
    role: 'admin',
    memberCount: project._count.members,
    createdAt: project.createdAt.toISOString(),
    boards: project.boards,
  };
}

export async function remove(projectId: string): Promise<{ ok: true }> {
  await prisma.project.delete({ where: { id: projectId } });
  logger.info({ projectId }, 'project deleted');
  return { ok: true };
}

export async function members(projectId: string): Promise<MemberDTO[]> {
  const rows = await prisma.projectMember.findMany({
    where: { projectId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { joinedAt: 'asc' },
  });
  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    role: row.role as Role,
    joinedAt: row.joinedAt.toISOString(),
  }));
}

export async function createInvite(
  projectId: string,
  createdById: string,
  expiresInDays = 7,
): Promise<{ token: string; url: string; expiresAt: string }> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  await prisma.invitation.create({
    data: {
      tokenHash: hashToken(token),
      projectId,
      createdById,
      role: 'editor',
      expiresAt,
    },
  });
  const url = `${env.APP_URL.replace(/\/$/, '')}/invite/${token}`;
  logger.info({ projectId, expiresAt: expiresAt.toISOString() }, 'invite created');
  return { token, url, expiresAt: expiresAt.toISOString() };
}

export async function acceptInvite(
  userId: string,
  token: string,
): Promise<{ projectId: string; projectName: string; role: Role }> {
  const invitation = await prisma.invitation.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { project: { select: { id: true, name: true } } },
  });
  if (!invitation || invitation.usedAt || invitation.expiresAt < new Date()) {
    throw badRequest('Ссылка устарела или уже использована');
  }
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: invitation.projectId },
    select: { ownerId: true, name: true },
  });
  if (project.ownerId !== userId) {
    await prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: invitation.projectId, userId } },
      create: { projectId: invitation.projectId, userId, role: invitation.role as Role },
      update: {},
    });
  }
  await prisma.invitation.update({
    where: { id: invitation.id },
    data: { usedAt: new Date() },
  });
  logger.info({ userId, projectId: invitation.projectId }, 'invite accepted');
  return {
    projectId: invitation.project.id,
    projectName: invitation.project.name,
    role: project.ownerId === userId ? 'admin' : (invitation.role as Role),
  };
}

export async function updateMemberRole(
  projectId: string,
  targetUserId: string,
  role: Role,
): Promise<MemberDTO> {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { ownerId: true },
  });
  if (project.ownerId === targetUserId) throw forbidden('Роль владельца менять нельзя');
  const member = await prisma.projectMember.findUnique({
    where: { projectId_userId: { projectId, userId: targetUserId } },
  });
  if (!member) throw notFound('Участник не найден');
  if (member.role === 'admin' && role !== 'admin') {
    const admins = await prisma.projectMember.count({ where: { projectId, role: 'admin' } });
    if (admins <= 1) throw conflict('В проекте должен остаться хотя бы один администратор');
  }
  const updated = await prisma.projectMember.update({
    where: { id: member.id },
    data: { role },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  return {
    id: updated.id,
    userId: updated.userId,
    name: updated.user.name,
    email: updated.user.email,
    role: updated.role as Role,
    joinedAt: updated.joinedAt.toISOString(),
  };
}

export async function removeMember(
  projectId: string,
  targetUserId: string,
): Promise<{ ok: true }> {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { ownerId: true },
  });
  if (project.ownerId === targetUserId) throw forbidden('Владельца проекта удалить нельзя');
  const result = await prisma.projectMember.deleteMany({
    where: { projectId, userId: targetUserId },
  });
  if (!result.count) throw notFound('Участник не найден');
  return { ok: true };
}

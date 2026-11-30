import type { AttachmentDTO } from '@flowly/shared';
import { prisma } from '../db.js';
import { badRequest, notFound } from '../errors.js';
import { publish } from '../events.js';
import { env } from '../env.js';
import { safeFilename } from '../utils/file.js';
import { toTaskDTO } from './task.service.js';

const MAX_PER_TASK = 10;

export function attachmentDTO(row: {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  createdAt: Date;
  uploadedBy: { id: string; name: string };
}): AttachmentDTO {
  return {
    id: row.id,
    filename: row.filename,
    mimeType: row.mimeType,
    size: row.size,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt.toISOString(),
    url: `/api/attachments/${row.id}/download`,
  };
}

export async function list(taskId: string): Promise<AttachmentDTO[]> {
  const rows = await prisma.attachment.findMany({
    where: { taskId },
    include: { uploadedBy: { select: { id: true, name: true } } },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(attachmentDTO);
}

export async function assertCanUpload(taskId: string, incomingCount: number): Promise<void> {
  const existing = await prisma.attachment.count({ where: { taskId } });
  if (existing + incomingCount > MAX_PER_TASK) {
    throw badRequest('На карточке максимум 10 вложений');
  }
}

export async function saveMany(
  userId: string,
  taskId: string,
  files: Express.Multer.File[],
): Promise<{ attachments: AttachmentDTO[]; projectId: string }> {
  await assertCanUpload(taskId, files.length);
  const rows = await prisma.$transaction(
    files.map((file) =>
      prisma.attachment.create({
        data: {
          taskId,
          filename: safeFilename(file.originalname),
          storedName: file.filename,
          mimeType: file.mimetype,
          size: file.size,
          uploadedById: userId,
        },
        include: { uploadedBy: { select: { id: true, name: true } } },
      }),
    ),
  );
  const project = await prisma.task.findUniqueOrThrow({
    where: { id: taskId },
    select: { column: { select: { board: { select: { projectId: true } } } } },
  });
  const fullTask = await prisma.task.findUniqueOrThrow({
    where: { id: taskId },
    include: {
      assignee: { select: { id: true, name: true } },
      watchers: { include: { user: { select: { id: true, name: true } } } },
      checklist: { orderBy: { order: 'asc' } },
      _count: { select: { comments: true, attachments: true } },
    },
  });
  publish(project.column.board.projectId, 'task.updated', { task: toTaskDTO(fullTask) }, userId);
  return {
    attachments: rows.map(attachmentDTO),
    projectId: project.column.board.projectId,
  };
}

export async function findForDownload(attachmentId: string) {
  const row = await prisma.attachment.findUnique({
    where: { id: attachmentId },
    include: {
      task: {
        select: {
          column: { select: { board: { select: { projectId: true } } } },
        },
      },
    },
  });
  if (!row) throw notFound('Вложение не найдено');
  return {
    ...row,
    projectId: row.task.column.board.projectId,
    absolutePath: `${env.UPLOAD_DIR}/${row.taskId}/${row.storedName}`,
  };
}

export async function remove(
  userId: string,
  attachmentId: string,
): Promise<{ ok: true; projectId: string }> {
  const row = await findForDownload(attachmentId);
  await prisma.attachment.delete({ where: { id: attachmentId } });
  const fullTask = await prisma.task.findUniqueOrThrow({
    where: { id: row.taskId },
    include: {
      assignee: { select: { id: true, name: true } },
      watchers: { include: { user: { select: { id: true, name: true } } } },
      checklist: { orderBy: { order: 'asc' } },
      _count: { select: { comments: true, attachments: true } },
      column: { select: { board: { select: { projectId: true } } } },
    },
  });
  publish(fullTask.column.board.projectId, 'task.updated', { task: toTaskDTO(fullTask) }, userId);
  return { ok: true, projectId: fullTask.column.board.projectId };
}

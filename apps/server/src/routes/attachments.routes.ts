import { promises as fs } from 'node:fs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { prisma } from '../db.js';
import { env } from '../env.js';
import { badRequest, notFound } from '../errors.js';
import { requireAuth, requireTaskRole } from '../middleware/auth.js';
import { asyncRoute } from '../middleware/error.js';
import * as attachments from '../services/attachment.service.js';
import { isAllowedFile, storedFilename } from '../utils/file.js';
import { ok } from '../utils/response.js';

const MAX_FILE_SIZE = 50 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: async (req, _file, callback) => {
      const directory = `${env.UPLOAD_DIR}/${req.params.taskId}`;
      try {
        await fs.mkdir(directory, { recursive: true });
        callback(null, directory);
      } catch (error) {
        callback(error as Error, directory);
      }
    },
    filename: (_req, file, callback) => callback(null, storedFilename(file.originalname)),
  }),
  limits: { fileSize: MAX_FILE_SIZE, files: 10 },
  fileFilter: (_req, file, callback) => {
    if (!isAllowedFile(file.mimetype, file.originalname)) {
      callback(badRequest('Такой тип файла не разрешён'));
      return;
    }
    callback(null, true);
  },
});

export const attachmentsRouter = Router();

attachmentsRouter.use(requireAuth());

async function resolveTaskFromAttachment(req: Request, _res: Response, next: NextFunction) {
  try {
    const row = await prisma.attachment.findUnique({
      where: { id: req.params.attachmentId },
      select: { taskId: true },
    });
    if (!row) throw notFound('Вложение не найдено');
    req.params.taskId = row.taskId;
    next();
  } catch (error) {
    next(error);
  }
}

attachmentsRouter.get(
  '/task/:taskId',
  requireTaskRole(),
  asyncRoute(async (req, res) => ok(res, await attachments.list(req.params.taskId))),
);

attachmentsRouter.get(
  '/:attachmentId/download',
  resolveTaskFromAttachment,
  requireTaskRole(),
  asyncRoute(async (req, res) => {
    const row = await attachments.findForDownload(req.params.attachmentId);
    try {
      await fs.access(row.absolutePath);
    } catch {
      throw notFound('Файл на диске не найден');
    }
    res.setHeader('Content-Type', row.mimeType);
    if (req.query.inline === '1') {
      res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(row.filename)}"`);
    } else {
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(row.filename)}"`,
      );
    }
    return res.sendFile(row.absolutePath);
  }),
);

attachmentsRouter.delete(
  '/:attachmentId',
  resolveTaskFromAttachment,
  requireTaskRole('admin', 'editor'),
  asyncRoute(async (req, res) => ok(res, await attachments.remove(req.user!.id, req.params.attachmentId))),
);

attachmentsRouter.post(
  '/task/:taskId',
  requireTaskRole('admin', 'editor'),
  asyncRoute(async (req, _res, next) => {
    await attachments.assertCanUpload(req.params.taskId, 0);
    next();
  }),
  (req, res, next) => upload.array('files', 10)(req, res, (error) => (error ? next(error) : next())),
  asyncRoute(async (req, res) => {
    const result = await attachments.saveMany(
      req.user!.id,
      req.params.taskId,
      (req.files as Express.Multer.File[]) ?? [],
    );
    return ok(res, result, 201);
  }),
);

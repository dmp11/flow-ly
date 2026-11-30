import { existsSync } from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './env.js';
import { logger } from './logger.js';
import { sse } from './sse.js';
import { openapiDocument } from './docs/openapi.js';
import { errorMiddleware, notFoundMiddleware } from './middleware/error.js';
import { attachmentsRouter } from './routes/attachments.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { boardsRouter } from './routes/boards.routes.js';
import { columnsRouter } from './routes/columns.routes.js';
import { eventsRouter } from './routes/events.routes.js';
import { notificationsRouter } from './routes/notifications.routes.js';
import { projectsRouter } from './routes/projects.routes.js';
import { tasksRouter } from './routes/tasks.routes.js';
import { ok } from './utils/response.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((item) => item.trim()),
      credentials: true,
    }),
  );
  app.use(
    pinoHttp({
      logger,
      autoLogging: { ignore: (req) => req.url?.startsWith('/api/events') ?? false },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const api = express.Router();
  api.get('/health', (_req, res) => ok(res, { status: 'ok', sseClients: sse.count() }));
  api.get('/openapi.json', (_req, res) => res.json(openapiDocument));
  api.use('/docs', swaggerUi.serve, swaggerUi.setup(openapiDocument, { customSiteTitle: 'Flowly API' }));
  api.use('/auth', authRouter);
  api.use('/projects', projectsRouter);
  api.use('/boards', boardsRouter);
  api.use('/columns', columnsRouter);
  api.use('/tasks', tasksRouter);
  api.use('/attachments', attachmentsRouter);
  api.use('/events', eventsRouter);
  api.use('/notifications', notificationsRouter);
  api.use(notFoundMiddleware);
  app.use('/api', api);

  const webDist = path.resolve(env.WEB_DIST ?? path.resolve(process.cwd(), '../web/dist'));
  const indexHtml = path.join(webDist, 'index.html');
  if (existsSync(webDist)) {
    app.use(express.static(webDist, { index: false, maxAge: '1h' }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      if (!existsSync(indexHtml)) return next();
      return res.sendFile(indexHtml);
    });
  }

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);
  return app;
}

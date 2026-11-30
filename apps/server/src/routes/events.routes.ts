import { Router, type Request, type Response } from 'express';
import { requireAuth, requireProjectRole } from '../middleware/auth.js';
import { sse } from '../sse.js';

export const eventsRouter = Router();

eventsRouter.get(
  '/stream',
  // EventSource не умеет ставить Authorization — для SSE допускаем короткий access-токен в query.
  requireAuth(true),
  requireProjectRole(),
  (req: Request, res: Response) => {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(`event: hello\ndata: ${JSON.stringify({ projectId: req.projectId })}\n\n`);

    const remove = sse.add(req.projectId!, res);
    req.on('close', remove);
  },
);

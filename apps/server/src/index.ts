import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { createApp } from './app.js';
import { disconnectPrisma } from './db.js';
import { env } from './env.js';
import { logger } from './logger.js';
import { checkDeadlines } from './services/notification.service.js';
import { sse } from './sse.js';

const app = createApp();

const keyPath = env.HTTPS_KEY;
const certPath = env.HTTPS_CERT;
const useHttps = !!(keyPath && certPath && existsSync(keyPath) && existsSync(certPath));

const server = useHttps
  ? https.createServer(
      { key: readFileSync(keyPath!), cert: readFileSync(certPath!) },
      app,
    )
  : http.createServer(app);

const heartbeat = setInterval(() => sse.heartbeat(), 25_000);
const deadlineCheck = setInterval(() => {
  checkDeadlines().catch((error) => logger.error({ err: error }, 'deadline check failed'));
}, 60 * 60 * 1000);

server.listen(env.PORT, '0.0.0.0', () => {
  logger.info(
    {
      port: env.PORT,
      mode: useHttps ? 'https' : 'http',
      appUrl: env.APP_URL,
      docs: `${env.APP_URL.replace(/\/$/, '')}/api/docs`,
    },
    'flowly server ready',
  );
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'shutting down');
  clearInterval(heartbeat);
  clearInterval(deadlineCheck);
  server.close(() => {
    void disconnectPrisma().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error({ err: reason }, 'unhandled rejection'));

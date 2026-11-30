import { PrismaClient } from '@prisma/client';
import { logger } from './logger.js';

export const prisma = new PrismaClient({
  log: [
    { level: 'warn', emit: 'event' },
    { level: 'error', emit: 'event' },
  ],
});

prisma.$on('warn', (event) => logger.warn({ prisma: event }, 'prisma warn'));
prisma.$on('error', (event) => logger.error({ prisma: event }, 'prisma error'));

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}

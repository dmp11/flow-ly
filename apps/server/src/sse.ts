import { randomUUID } from 'node:crypto';
import type { Response } from 'express';
import type { SSEEvent } from '@flowly/shared';
import { logger } from './logger.js';

interface Client {
  id: string;
  projectId: string;
  res: Response;
}

export class SSEBus {
  private readonly clients = new Map<string, Set<Client>>();

  add(projectId: string, res: Response): () => void {
    const client: Client = { id: randomUUID(), projectId, res };
    const bucket = this.clients.get(projectId) ?? new Set<Client>();
    bucket.add(client);
    this.clients.set(projectId, bucket);
    logger.info({ projectId, clientId: client.id }, 'sse client connected');

    return () => {
      bucket.delete(client);
      if (bucket.size === 0) this.clients.delete(projectId);
      logger.info({ projectId, clientId: client.id }, 'sse client disconnected');
    };
  }

  publish(event: SSEEvent): void {
    const bucket = this.clients.get(event.projectId);
    if (!bucket?.size) return;
    const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of bucket) {
      client.res.write(payload);
    }
    logger.debug(
      { projectId: event.projectId, type: event.type, clients: bucket.size },
      'sse event published',
    );
  }

  heartbeat(): void {
    for (const bucket of this.clients.values()) {
      for (const client of bucket) {
        client.res.write(': ping\n\n');
      }
    }
  }

  count(projectId?: string): number {
    if (projectId) return this.clients.get(projectId)?.size ?? 0;
    let total = 0;
    for (const bucket of this.clients.values()) total += bucket.size;
    return total;
  }
}

export const sse = new SSEBus();

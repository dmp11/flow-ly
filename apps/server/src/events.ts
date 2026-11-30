import type { EventType, SSEEvent } from '@flowly/shared';
import { sse } from './sse.js';

export function publish<T>(
  projectId: string,
  type: EventType,
  payload: T,
  actorId: string | null = null,
): void {
  const event: SSEEvent<T> = {
    type,
    projectId,
    actorId,
    at: new Date().toISOString(),
    payload,
  };
  sse.publish(event);
}

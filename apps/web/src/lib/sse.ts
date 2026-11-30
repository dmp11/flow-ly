import type { SSEEvent } from '@flowly/shared';
import { getAccessToken } from './api.ts';

export function subscribeToProject(
  projectId: string,
  onEvent: (event: SSEEvent) => void,
): EventSource {
  const token = getAccessToken();
  const url = new URL('/api/events/stream', window.location.origin);
  url.searchParams.set('projectId', projectId);
  if (token) url.searchParams.set('token', token);
  const source = new EventSource(url.toString());
  const types = [
    'hello',
    'task.created',
    'task.updated',
    'task.moved',
    'task.deleted',
    'comment.added',
    'column.updated',
    'notification.created',
  ];
  for (const type of types) {
    source.addEventListener(type, (message) => {
      try {
        const data = JSON.parse((message as MessageEvent).data) as SSEEvent;
        onEvent(data);
      } catch {
        // молчим: события с битой структурой не должны ломать доску
      }
    });
  }
  source.onerror = () => {
    // Браузер сам переподключит — ничего не делаем вручную.
  };
  return source;
}

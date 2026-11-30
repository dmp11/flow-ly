import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/logger.js', () => ({
  logger: { info: vi.fn(), debug: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

const { SSEBus } = await import('../src/sse.js');

function fakeResponse() {
  return { write: vi.fn() } as unknown as import('express').Response;
}

describe('SSEBus', () => {
  it('отправляет событие только подписчикам проекта и считает клиентов', () => {
    const bus = new SSEBus();
    const first = fakeResponse();
    const second = fakeResponse();
    const other = fakeResponse();

    const removeFirst = bus.add('project-1', first);
    bus.add('project-1', second);
    bus.add('project-2', other);
    expect(bus.count()).toBe(3);
    expect(bus.count('project-1')).toBe(2);

    bus.publish({
      type: 'task.created',
      projectId: 'project-1',
      actorId: 'user-1',
      at: '2026-11-30T00:00:00.000Z',
      payload: { task: { id: 'task-1' } },
    });

    expect(first.write).toHaveBeenCalledTimes(1);
    expect(second.write).toHaveBeenCalledTimes(1);
    expect(other.write).not.toHaveBeenCalled();
    expect(String(vi.mocked(first.write).mock.calls[0]![0])).toContain('event: task.created');

    bus.heartbeat();
    expect(first.write).toHaveBeenCalledTimes(2);

    removeFirst();
    expect(bus.count('project-1')).toBe(1);
  });
});

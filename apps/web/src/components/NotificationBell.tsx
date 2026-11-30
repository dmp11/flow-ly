import { useCallback, useEffect, useRef, useState } from 'react';
import type { NotificationDTO } from '@flowly/shared';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../store/auth.tsx';

export function NotificationBell() {
  const { user, projects } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const result = await apiRequest<NotificationDTO[]>('/api/notifications');
      setItems(result);
    } catch {
      setItems([]);
    }
  }, [user]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    function outside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, []);

  const unread = items.filter((item) => !item.readAt).length;

  async function markAllRead() {
    const ids = items.filter((item) => !item.readAt).map((item) => item.id);
    if (!ids.length) return;
    await apiRequest('/api/notifications/read', { method: 'POST', body: { ids } });
    await load();
  }

  return (
    <div className="bell" ref={containerRef}>
      <button
        className="bell__button"
        type="button"
        aria-expanded={open}
        aria-label={unread ? `Уведомления, непрочитанных: ${unread}` : 'Уведомления'}
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open) void load();
        }}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unread > 0 ? <span className="bell__dot">{unread > 9 ? '9+' : unread}</span> : null}
      </button>
      {open ? (
        <div className="bell__panel card">
          <div className="bell__head">
            <span className="mono">уведомления</span>
            {unread > 0 ? (
              <button className="btn btn--ghost btn--sm" type="button" onClick={() => void markAllRead()}>
                Прочитать всё
              </button>
            ) : null}
          </div>
          <div className="bell__list">
            {items.length === 0 ? (
              <p className="muted" style={{ padding: '1rem' }}>Пока ничего не случилось. Так и должно быть.</p>
            ) : (
              items.map((item) => (
                <div key={item.id} className={`bell__item${item.readAt ? '' : ' is-unread'}`}>
                  <span className="mono bell__itemtype">{item.type === 'mention' ? 'упоминание' : item.type === 'assignment' ? 'назначение' : 'дедлайн'}</span>
                  <p className="bell__itemtext">{item.text}</p>
                  <span className="muted mono bell__itemtime">{new Date(item.createdAt).toLocaleString('ru-RU')}</span>
                </div>
              ))
            )}
          </div>
          {projects[0] ? <p className="bell__hint muted">Только уведомления текущего профиля</p> : null}
        </div>
      ) : null}
    </div>
  );
}

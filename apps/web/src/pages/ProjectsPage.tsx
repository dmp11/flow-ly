import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MICROCOPY } from '@flowly/shared';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../store/auth.tsx';

export function ProjectsPage() {
  const { projects, refreshProjects, user } = useAuth();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiRequest('/api/projects', { method: 'POST', body: { name: name.trim() } });
      setName('');
      await refreshProjects();
    } catch (createError) {
      const message = createError instanceof Error ? createError.message : MICROCOPY.error;
      setError(message);
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="page">
      <div className="page__head">
        <div>
          <p className="mono page__kicker">проекты</p>
          <h1 className="page__title">Ваши потоки</h1>
          <p className="muted">Выберите проект и откройте доску. Создавать проекты может любой участник; права управляет администратор.</p>
        </div>
      </div>
      <div className="projects-grid">
        {projects.map((project) => (
          <Link key={project.id} to={`/projects/${project.id}`} className="project-card card">
            <span className="mono project-card__role">{project.role === 'admin' ? 'администратор' : project.role === 'editor' ? 'редактор' : 'наблюдатель'}</span>
            <h2 className="project-card__title">{project.name}</h2>
            <p className="muted">Доски: {project.boards.map((board) => board.name).join(', ') || '—'}</p>
            <p className="mono project-card__meta">{project.memberCount} участн.</p>
          </Link>
        ))}
        {projects.length === 0 ? (
          <div className="project-card card project-card--empty">
            <p>{MICROCOPY.noTasks}</p>
          </div>
        ) : null}
      </div>
      <form className="project-create card" onSubmit={(event) => void handleCreate(event)}>
        <h3>Новый проект</h3>
        <div className="project-create__row">
          <input
            className="input"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Например: Спринт 14"
            aria-label="Название проекта"
          />
          <button className="btn btn--primary" type="submit" disabled={creating}>
            {creating ? 'Создаём…' : 'Создать проект'}
          </button>
        </div>
        {error ? <p className="field__error">{error}</p> : null}
        <p className="field__hint">После создания появится доска «Основная» с четырьмя колонками: Бэклог, Очередь, В работе, Готово.</p>
        <p className="field__hint">Войдены как <span className="mono">{user?.email}</span></p>
      </form>
    </div>
  );
}

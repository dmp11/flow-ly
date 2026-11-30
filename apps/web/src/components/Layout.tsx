import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import type { Role } from '@flowly/shared';
import { FlowlyLogo } from './FlowlyLogo.tsx';
import { NotificationBell } from './NotificationBell.tsx';
import { useAuth } from '../store/auth.tsx';

function roleLabel(role: Role): string {
  if (role === 'admin') return 'Администратор';
  if (role === 'editor') return 'Редактор';
  return 'Наблюдатель';
}

export function Layout() {
  const { user, logout, projects } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="layout">
      <header className="layout__topbar">
        <div className="layout__brand">
          <FlowlyLogo />
          <span className="layout__tag mono">поток задач · спокойный лид</span>
        </div>
        <nav className="layout__nav" aria-label="Основная навигация">
          <NavLink to="/projects" className={({ isActive }) => `layout__navlink${isActive ? ' is-active' : ''}`}>
            Проекты
          </NavLink>
          {projects[0] ? (
            <NavLink
              to={`/projects/${projects[0].id}`}
              className={({ isActive }) => `layout__navlink${isActive ? ' is-active' : ''}`}
            >
              Доски
            </NavLink>
          ) : null}
        </nav>
        <div className="layout__actions">
          <NotificationBell />
          <span className="layout__user mono">
            {user?.name}
            {projects[0] ? ` · ${roleLabel(projects[0].role)}` : ''}
          </span>
          <button
            className="btn btn--ghost btn--sm"
            type="button"
            onClick={() => {
              void logout().then(() => navigate('/login'));
            }}
          >
            Выйти
          </button>
        </div>
      </header>
      <div className="layout__body">
        <Outlet />
      </div>
    </div>
  );
}

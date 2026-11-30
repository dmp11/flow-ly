import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FlowlyLogo } from '../components/FlowlyLogo.tsx';
import { apiRequest } from '../lib/api.ts';
import { useAuth } from '../store/auth.tsx';

export function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const { user, refreshProjects } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || !token) return;
    void (async () => {
      try {
        const result = await apiRequest<{ projectId: string }>('/api/projects/invites/accept', {
          method: 'POST',
          body: { token },
        });
        await refreshProjects();
        navigate(`/projects/${result.projectId}`, { replace: true });
      } catch (submitError) {
        const message = submitError instanceof Error ? submitError.message : 'Не получилось принять приглашение';
        setError(message);
      }
    })();
  }, [user, token, navigate, refreshProjects]);

  if (!user) {
    return (
      <div className="auth">
        <div className="auth__panel card">
          <FlowlyLogo />
          <h1 className="auth__title">Приглашение</h1>
          <p className="auth__lead">Войдите или создайте аккаунт, чтобы присоединиться к проекту.</p>
          <Link className="btn btn--primary" to="/login">Войти</Link>
          <p className="muted"><Link to="/register">Создать аккаунт</Link></p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth">
      <div className="auth__panel card">
        <FlowlyLogo />
        <h1 className="auth__title">Принимаем приглашение…</h1>
        {error ? <p className="field__error">{error}</p> : <p className="muted">Секундочку, проверяем ссылку.</p>}
        {error ? <Link className="btn" to="/projects">К проектам</Link> : null}
      </div>
    </div>
  );
}

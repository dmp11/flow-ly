import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { MICROCOPY } from '@flowly/shared';
import { FlowlyLogo } from '../components/FlowlyLogo.tsx';
import { useAuth } from '../store/auth.tsx';

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/projects" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/projects', { replace: true });
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : MICROCOPY.error;
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth">
      <div className="auth__panel card">
        <div className="auth__brand">
          <FlowlyLogo />
          <p className="auth__kicker mono">вход в поток</p>
        </div>
        <h1 className="auth__title">С возвращением</h1>
        <p className="auth__lead">Задачи видны, шаг понятен, результат заслужен.</p>
        <form className="auth__form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="field">
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">Пароль</label>
            <input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </div>
          {error ? <p className="field__error">{error}</p> : null}
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {submitting ? 'Входим…' : 'Войти'}
          </button>
        </form>
        <div className="auth__footer">
          <Link to="/forgot-password">Забыли пароль?</Link>
          <span className="muted">Нет аккаунта? <Link to="/register">Зарегистрироваться</Link></span>
        </div>
      </div>
    </div>
  );
}

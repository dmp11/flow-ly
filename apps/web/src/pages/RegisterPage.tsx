import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { MICROCOPY } from '@flowly/shared';
import { FlowlyLogo } from '../components/FlowlyLogo.tsx';
import { useAuth } from '../store/auth.tsx';

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/projects" replace />;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Пароль — минимум 8 символов');
      return;
    }
    setSubmitting(true);
    try {
      await register(name, email, password);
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
          <p className="auth__kicker mono">новый поток</p>
        </div>
        <h1 className="auth__title">Создайте аккаунт</h1>
        <p className="auth__lead">Доска станет местом, где видно прогресс, а не людей.</p>
        <form className="auth__form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="field">
            <label className="label" htmlFor="name">Имя</label>
            <input id="name" className="input" type="text" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
          </div>
          <div className="field">
            <label className="label" htmlFor="email">Email</label>
            <input id="email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </div>
          <div className="field">
            <label className="label" htmlFor="password">Пароль</label>
            <input id="password" className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
            <span className="field__hint">Минимум 8 символов</span>
          </div>
          {error ? <p className="field__error">{error}</p> : null}
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {submitting ? 'Создаём…' : 'Создать аккаунт'}
          </button>
        </form>
        <div className="auth__footer">
          <span className="muted">Уже есть аккаунт? <Link to="/login">Войти</Link></span>
        </div>
      </div>
    </div>
  );
}

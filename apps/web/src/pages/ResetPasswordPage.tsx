import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { MICROCOPY } from '@flowly/shared';
import { FlowlyLogo } from '../components/FlowlyLogo.tsx';
import { apiRequest } from '../lib/api.ts';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/auth/reset-password', { method: 'POST', body: { token, password } });
      navigate('/login', { replace: true });
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : MICROCOPY.error;
      setError(message);
    }
  }

  return (
    <div className="auth">
      <div className="auth__panel card">
        <div className="auth__brand"><FlowlyLogo /></div>
        <h1 className="auth__title">Новый пароль</h1>
        {!token ? <p className="field__error">Ссылка неполная. Запросите восстановление снова.</p> : (
          <form className="auth__form" onSubmit={(event) => void handleSubmit(event)}>
            <div className="field">
              <label className="label" htmlFor="password">Пароль (минимум 8 символов)</label>
              <input id="password" className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} required />
            </div>
            {error ? <p className="field__error">{error}</p> : null}
            <button className="btn btn--primary" type="submit">Сохранить пароль</button>
          </form>
        )}
        <div className="auth__footer"><Link to="/login">Войти</Link></div>
      </div>
    </div>
  );
}

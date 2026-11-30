import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MICROCOPY } from '@flowly/shared';
import { FlowlyLogo } from '../components/FlowlyLogo.tsx';
import { apiRequest } from '../lib/api.ts';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/auth/forgot-password', { method: 'POST', body: { email } });
      setSent(true);
    } catch (submitError) {
      const message = submitError instanceof Error ? submitError.message : MICROCOPY.error;
      setError(message);
    }
  }

  return (
    <div className="auth">
      <div className="auth__panel card">
        <div className="auth__brand"><FlowlyLogo /></div>
        <h1 className="auth__title">Восстановление</h1>
        {sent ? (
          <p className="auth__lead">Если аккаунт есть, ссылка появится в логах сервера (MVP). Проверьте консоль, где запущен backend.</p>
        ) : (
          <>
            <p className="auth__lead">Укажем путь назад. Без спама, без суеты.</p>
            <form className="auth__form" onSubmit={(event) => void handleSubmit(event)}>
              <div className="field">
                <label className="label" htmlFor="email">Email</label>
                <input id="email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
              </div>
              {error ? <p className="field__error">{error}</p> : null}
              <button className="btn btn--primary" type="submit">Отправить ссылку</button>
            </form>
          </>
        )}
        <div className="auth__footer"><Link to="/login">Вернуться ко входу</Link></div>
      </div>
    </div>
  );
}

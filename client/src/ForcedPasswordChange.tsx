import { useState } from 'react';
import { LockKeyhole, ShieldCheck } from 'lucide-react';

type ForcedPasswordChangeProps = {
  userName: string;
  loading: boolean;
  error: string;
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void> | void;
  onLogout: () => void;
};

export default function ForcedPasswordChange({
  userName,
  loading,
  error,
  onSubmit,
  onLogout,
}: ForcedPasswordChangeProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState('');

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLocalError('');
    if (newPassword !== confirmPassword) {
      setLocalError('A confirmação não confere com a nova senha.');
      return;
    }
    await onSubmit(currentPassword, newPassword);
  }

  return (
    <main className="login-page">
      <div className="login-card">
        <section className="login-brand-panel" aria-label="UNIVC">
          <div className="univc-lockup">
            <div className="univc-logo" role="img" aria-label="Centro Universitário Vale do Cricaré">
              <img src="/assets/univc-logo.png" alt="" />
            </div>
          </div>
          <div className="login-brand-caption">
            <b>PIAA</b>
            <span>Troca obrigatória de senha</span>
          </div>
        </section>

        <section className="login-form-panel">
          <header className="login-heading">
            <div className="login-mobile-brand">UNIVC <span>·</span> PIAA</div>
            <h1>Defina uma nova senha</h1>
            <p>
              Olá, {userName}. Por segurança, troque a senha inicial antes de acessar o sistema.
            </p>
          </header>

          <form onSubmit={handleSubmit} className="login-form">
            <label htmlFor="piaa-current-password">Senha atual</label>
            <div className="login-input-wrap">
              <LockKeyhole size={17} aria-hidden="true" />
              <input
                id="piaa-current-password"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={event => setCurrentPassword(event.target.value)}
                required
              />
            </div>

            <label htmlFor="piaa-new-password">Nova senha</label>
            <div className="login-input-wrap">
              <LockKeyhole size={17} aria-hidden="true" />
              <input
                id="piaa-new-password"
                type="password"
                autoComplete="new-password"
                minLength={10}
                value={newPassword}
                onChange={event => setNewPassword(event.target.value)}
                required
                placeholder="Mínimo de 10 caracteres"
              />
            </div>

            <label htmlFor="piaa-confirm-password">Confirmar nova senha</label>
            <div className="login-input-wrap">
              <LockKeyhole size={17} aria-hidden="true" />
              <input
                id="piaa-confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={10}
                value={confirmPassword}
                onChange={event => setConfirmPassword(event.target.value)}
                required
              />
            </div>

            {(localError || error) && (
              <div className="login-error" role="alert">
                {localError || error}
              </div>
            )}

            <button className="login-submit" disabled={loading}>
              {loading ? 'Salvando…' : 'Salvar nova senha'}
            </button>
            <button type="button" className="secondary" onClick={onLogout} disabled={loading}>
              Sair
            </button>
          </form>

          <footer className="login-panel-footer">
            <span className="footer-seal">
              <ShieldCheck size={13} /> Política mínima de 10 caracteres
            </span>
          </footer>
        </section>
      </div>
    </main>
  );
}

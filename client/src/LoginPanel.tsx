import { useState } from 'react';
import { Eye, EyeOff, LockKeyhole, LogIn, UserRound } from 'lucide-react';

type LoginValues = { email: string; password: string };

type LoginPanelProps = {
  login: LoginValues;
  error: string;
  loading: boolean;
  onLogin: (event: React.FormEvent<HTMLFormElement>) => void;
  onChange: (field: keyof LoginValues, value: string) => void;
};

export default function LoginPanel({ login, error, loading, onLogin, onChange }: LoginPanelProps) {
  const [showPassword, setShowPassword] = useState(false);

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
            <span>Plataforma Integrada de Avaliação Acadêmica</span>
          </div>
        </section>

        <section className="login-form-panel">
          <header className="login-heading">
            <div className="login-mobile-brand">UNIVC <span>·</span> PIAA</div>
            <h1>Acesso ao Sistema</h1>
            <p>Informe suas credenciais para continuar.</p>
          </header>

          <form onSubmit={onLogin} className="login-form">
            <label htmlFor="piaa-login">Usuário</label>
            <div className="login-input-wrap">
              <UserRound size={17} aria-hidden="true" />
              <input
                id="piaa-login"
                type="text"
                autoComplete="username"
                placeholder="Informe seu usuário"
                value={login.email}
                onChange={event => onChange('email', event.target.value)}
                required
              />
            </div>

            <label htmlFor="piaa-password">Senha</label>
            <div className="login-input-wrap">
              <LockKeyhole size={17} aria-hidden="true" />
              <input
                id="piaa-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Informe sua senha"
                value={login.password}
                onChange={event => onChange('password', event.target.value)}
                required
              />
              <button
                type="button"
                className="password-visibility"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                onClick={() => setShowPassword(value => !value)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>

            {error && <div className="login-error" role="alert">{error}</div>}

            <button className="login-submit" disabled={loading}>
              {loading ? 'Entrando…' : <>Entrar <LogIn size={17} /></>}
            </button>
          </form>

          <footer className="login-panel-footer">
            <span className="footer-seal"><LockKeyhole size={13} /> Acesso acadêmico UNIVC</span>
            <span>Ambiente demonstrativo</span>
          </footer>
        </section>
      </div>
    </main>
  );
}

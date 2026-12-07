import { X } from 'lucide-react';

type UserForm = { id: string; name: string; email: string; password: string; role: string };

type UserFormModalProps = {
  form: UserForm;
  loading: boolean;
  error: string;
  onChange: (field: 'name' | 'email' | 'password' | 'role', value: string) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
};

const roles = [
  ['ADMIN', 'Administrador'],
  ['PROFESSOR', 'Professor'],
  ['APOIO', 'Apoio acadêmico'],
  ['COORDENADOR', 'Coordenador'],
  ['STUDENT', 'Aluno'],
];

export default function UserFormModal({ form, loading, error, onChange, onSubmit, onClose }: UserFormModalProps) {
  const editing = Boolean(form.id);
  return (
    <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
        <div className="modal-head">
          <div><div className="eyebrow">USUÁRIOS E ACESSOS</div><h2 id="user-modal-title">{editing ? 'Editar usuário' : 'Novo usuário'}</h2></div>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar"><X /></button>
        </div>
        <form className="form-stack" onSubmit={onSubmit}>
          <label>Nome completo<input autoFocus value={form.name} onChange={event => onChange('name', event.target.value)} minLength={2} required placeholder="Ex.: Maria da Silva" /></label>
          <label>E-mail institucional<input type="email" autoComplete="email" value={form.email} onChange={event => onChange('email', event.target.value)} required placeholder="nome@univc.br" /></label>
          <label>Perfil de acesso<select value={form.role} onChange={event => onChange('role', event.target.value)}>{roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>{editing ? 'Nova senha (opcional)' : 'Senha inicial'}<input type="password" autoComplete="new-password" value={form.password} onChange={event => onChange('password', event.target.value)} minLength={10} required={!editing} placeholder={editing ? 'Deixe em branco para manter a senha atual' : 'Mínimo de 10 caracteres'} /></label>
          {error && <div className="alert error">{error}</div>}
          <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancelar</button><button className="primary" disabled={loading}>{loading ? 'Salvando…' : editing ? 'Salvar alterações' : 'Criar usuário'}</button></div>
        </form>
      </div>
    </div>
  );
}

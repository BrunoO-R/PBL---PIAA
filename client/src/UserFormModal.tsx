import ModalDialog from './ModalDialog';
import { X } from 'lucide-react';

type UserForm = { id: string; name: string; email: string; password: string; role: string; matriculation: string; classId: string };
type ClassOption = { id: string; name: string; course: { name: string }; period: { label: string } };

type UserFormModalProps = {
  form: UserForm;
  classes: ClassOption[];
  loading: boolean;
  error: string;
  onChange: (field: 'name' | 'email' | 'password' | 'role' | 'matriculation' | 'classId', value: string) => void;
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

export default function UserFormModal({ form, classes, loading, error, onChange, onSubmit, onClose }: UserFormModalProps) {
  const editing = Boolean(form.id);
  return (
    <ModalDialog labelledBy="user-modal-title" maxWidth={560} onClose={onClose}>
      <div className="modal-head">
        <div>
          <div className="eyebrow">USUÁRIOS E ACESSOS</div>
          <h2 id="user-modal-title">{editing ? 'Editar usuário' : 'Novo usuário'}</h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><X /></button>
      </div>
      <form className="modal-form" onSubmit={onSubmit}>
        <div className="modal-body form-stack">
          <label>Nome completo<input autoFocus value={form.name} onChange={event => onChange('name', event.target.value)} minLength={2} required placeholder="Ex.: Maria da Silva" /></label>
          <label>E-mail institucional<input type="email" autoComplete="email" value={form.email} onChange={event => onChange('email', event.target.value)} required placeholder="nome@univc.br" /></label>
          <label>Perfil de acesso<select value={form.role} onChange={event => onChange('role', event.target.value)}>{roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          {form.role === 'STUDENT' && (
            <>
              <label>Número da matrícula<input value={form.matriculation} onChange={event => onChange('matriculation', event.target.value)} minLength={3} maxLength={30} required placeholder="Ex.: 2026001001" /></label>
              <label>Turma<select value={form.classId} onChange={event => onChange('classId', event.target.value)} required><option value="">Selecione a turma</option>{classes.map(item => <option key={item.id} value={item.id}>{item.course.name} · {item.period.label} · {item.name}</option>)}</select></label>
            </>
          )}
          <label>{editing ? 'Nova senha (opcional)' : 'Senha inicial'}<input type="password" autoComplete="new-password" value={form.password} onChange={event => onChange('password', event.target.value)} minLength={10} required={!editing} placeholder={editing ? 'Deixe em branco para manter a senha atual' : 'Mínimo de 10 caracteres'} /></label>
          {error && <div className="alert error">{error}</div>}
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
          <button type="submit" className="primary" disabled={loading}>{loading ? 'Salvando…' : editing ? 'Salvar alterações' : 'Criar usuário'}</button>
        </div>
      </form>
    </ModalDialog>
  );
}

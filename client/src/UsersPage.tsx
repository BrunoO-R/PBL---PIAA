import { Pencil, Trash2, UserCheck, UserPlus, UserRound, UserX } from 'lucide-react';

export type ManagedAccount = {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'PROFESSOR' | 'APOIO' | 'COORDENADOR' | 'STUDENT';
  matriculation?: string | null;
  classId?: string | null;
  active: boolean;
  createdAt: string;
};

const labels: Record<ManagedAccount['role'], string> = {
  ADMIN: 'Administrador',
  PROFESSOR: 'Professor',
  APOIO: 'Apoio acadêmico',
  COORDENADOR: 'Coordenador',
  STUDENT: 'Aluno',
};

type UsersPageProps = {
  accounts: ManagedAccount[];
  currentUserId: string;
  onCreate: () => void;
  onEdit: (account: ManagedAccount) => void;
  onToggle: (account: ManagedAccount) => void;
  onDelete: (account: ManagedAccount) => void;
};

export default function UsersPage({ accounts, currentUserId, onCreate, onEdit, onToggle, onDelete }: UsersPageProps) {
  return (
    <section className="panel table-panel">
      <div className="panel-head users-page-head">
        <div>
          <h2>Usuários e níveis de acesso</h2>
          <p>Cadastre pessoas e gerencie os perfis que podem acessar o PIAA.</p>
        </div>
        <button className="primary" onClick={onCreate}><UserPlus size={16} /> Novo usuário</button>
      </div>

      {accounts.length === 0 ? (
        <div className="empty users-empty"><UserRound size={28} /><b>Nenhum usuário cadastrado</b><p>Crie um usuário para começar.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="users-table responsive-table">
            <thead><tr><th>USUÁRIO</th><th>PERFIL</th><th>ACESSO</th><th>CADASTRO</th><th>AÇÕES</th></tr></thead>
            <tbody>
              {accounts.map(account => (
                <tr key={account.id}>
                  <td className="cell-title"><div className="account-cell"><span className="account-avatar"><UserRound size={16} /></span><span><b>{account.name}</b><small>{account.email}</small></span></div></td>
                  <td data-label="Perfil"><span className="tag blue">{labels[account.role]}</span></td>
                  <td data-label="Acesso"><span className={`tag ${account.active ? 'green' : 'amber'}`}>{account.active ? 'Ativo' : 'Desativado'}</span></td>
                  <td data-label="Cadastro">{new Date(account.createdAt).toLocaleDateString('pt-BR')}</td>
                  <td className="cell-actions"><div className="user-actions">
                    <button className="mini-action" onClick={() => onEdit(account)} title="Editar usuário"><Pencil size={14} /> Editar</button>
                    <button className="mini-action" disabled={account.id === currentUserId} onClick={() => onToggle(account)} title={account.id === currentUserId ? 'Você não pode desativar seu próprio acesso' : undefined}>
                      {account.active ? <><UserX size={14} /> Desativar</> : <><UserCheck size={14} /> Reativar</>}
                    </button>
                    <button className="mini-action danger-action" disabled={account.id === currentUserId} onClick={() => onDelete(account)} title="Remover usuário"><Trash2 size={14}/> Remover</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="users-footnote">Desativar um acesso impede novos logins e preserva os registros acadêmicos associados.</p>
    </section>
  );
}

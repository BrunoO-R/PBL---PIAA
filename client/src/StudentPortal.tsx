import { GraduationCap, LogOut, ShieldCheck } from 'lucide-react';

export default function StudentPortal({user,onLogout}:{user:{name:string;email:string};onLogout:()=>void}){
 return <div className="student-shell">
  <header className="student-topbar"><div className="student-brand"><span><GraduationCap size={21}/></span><div><b>PIAA</b><small>UNIVC · Vale do Cricaré</small></div></div><div className="student-account"><span>{user.name}</span><button className="secondary" onClick={onLogout}><LogOut size={15}/> Sair</button></div></header>
  <main className="student-main"><div className="eyebrow">PORTAL DO ALUNO</div><h1>Olá, {user.name}</h1><p className="muted">Seu acesso de estudante está ativo.</p><section className="panel student-notice"><span><ShieldCheck size={23}/></span><div><h2>Conta de aluno criada</h2><p>A consulta de avaliações, notas e histórico será liberada quando o cadastro acadêmico do aluno estiver vinculado ao sistema. Por enquanto, este perfil não acessa materiais, avaliações ou dados de outras pessoas.</p></div></section><small className="student-email">Conta: {user.email}</small></main>
 </div>;
}

import { useEffect, useState } from 'react';
import { LockKeyhole, Save, ShieldCheck, UsersRound } from 'lucide-react';

export type PermissionInfo={key:string;label:string;description:string};
export type PermissionRole={role:string;label:string;editable:boolean;permissions:string[]};
export type PermissionMatrix={catalog:PermissionInfo[];roles:PermissionRole[];adminFixed:boolean};

export default function RolePermissionsPage({matrix,savingRole,onSave}:{matrix:PermissionMatrix|null;savingRole:string|null;onSave:(role:string,permissions:string[])=>void}){
 const [draft,setDraft]=useState<Record<string,string[]>>({});
 useEffect(()=>{if(matrix)setDraft(Object.fromEntries(matrix.roles.map(role=>[role.role,role.permissions])));},[matrix]);
 if(!matrix)return <section className="panel"><div className="empty"><ShieldCheck size={28}/><b>Carregando permissões</b></div></section>;
 return <div className="permissions-layout">
  <section className="panel permissions-intro"><span className="settings-service-icon"><ShieldCheck size={20}/></span><div><h2>Permissões por perfil</h2><p>Escolha quais áreas cada perfil pode consultar ou alterar. As mudanças passam a ser aplicadas também pela API.</p></div><div className="permission-fixed"><LockKeyhole size={17}/><span><b>Administrador</b><small>Acesso total fixo; não pode ser reduzido nesta tela.</small></span></div></section>
  <div className="permission-role-grid">{matrix.roles.map(role=>{
   const selected=draft[role.role]||[];
   return <section className="panel permission-role" key={role.role}><div className="panel-head"><div><h2>{role.label}</h2><p>{role.editable?'Ajuste as permissões deste perfil.':'O perfil Aluno fica isolado até a criação de uma área acadêmica própria.'}</p></div><UsersRound size={19} color="#4d7395"/></div>
    <div className="permission-list">{matrix.catalog.map(item=><label className={`permission-option ${!role.editable?'locked':''}`} key={item.key}><input type="checkbox" checked={selected.includes(item.key)} disabled={!role.editable} onChange={event=>setDraft(current=>({...current,[role.role]:event.target.checked?[...(current[role.role]||[]),item.key]:(current[role.role]||[]).filter(key=>key!==item.key)}))}/><span><b>{item.label}</b><small>{item.description}</small></span></label>)}</div>
    {role.editable?<button className="primary" disabled={savingRole===role.role} onClick={()=>onSave(role.role,selected)}><Save size={15}/>{savingRole===role.role?'Salvando...':'Salvar permissões'}</button>:<div className="hint permission-locked-note"><LockKeyhole size={16}/> As permissões do aluno permanecem bloqueadas para proteger dados de professores e colegas.</div>}
   </section>;
  })}</div>
 </div>;
}

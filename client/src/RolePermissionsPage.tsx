import { useEffect, useState } from 'react';
import { Eye, LockKeyhole, Save, ShieldCheck, UsersRound } from 'lucide-react';

export type PermissionInfo={key:string;label:string;description:string};
export type PermissionRole={role:string;label:string;editable:boolean;permissions:string[]};
export type PermissionMatrix={catalog:PermissionInfo[];roles:PermissionRole[];adminFixed:boolean};

export default function RolePermissionsPage({matrix,savingRole,onSave,onTestProfile}:{matrix:PermissionMatrix|null;savingRole:string|null;onSave:(role:string,permissions:string[])=>void;onTestProfile:(role:string)=>void}){
 const [draft,setDraft]=useState<Record<string,string[]>>({});
 const [testingRole,setTestingRole]=useState<string|null>(null);
 useEffect(()=>{if(matrix)setDraft(Object.fromEntries(matrix.roles.map(role=>[role.role,role.permissions])));},[matrix]);
 if(!matrix)return <section className="panel"><div className="empty"><ShieldCheck size={28}/><b>Carregando permissões</b></div></section>;
 return <div className="permissions-layout">
  <section className="panel permissions-intro"><span className="settings-service-icon"><ShieldCheck size={20}/></span><div><h2>Permissões por perfil</h2><p>Escolha quais áreas cada perfil pode consultar ou alterar. As mudanças passam a ser aplicadas também pela API.</p></div><div className="permission-fixed"><LockKeyhole size={17}/><span><b>Administrador</b><small>Acesso total fixo; não pode ser reduzido nesta tela.</small></span></div></section>
  <section className="panel profile-testing"><div className="panel-head"><div><h2>Testar perfil</h2><p>Abra uma sessão temporária para conferir as telas e permissões de cada perfil.</p></div><Eye size={19} color="#4d7395"/></div><div className="profile-test-list">{matrix.roles.map(role=><button className="profile-test-card" key={role.role} disabled={Boolean(testingRole)} onClick={()=>{setTestingRole(role.role);onTestProfile(role.role);}}><span className="profile-test-icon"><UsersRound size={18}/></span><span><b>{role.label}</b><small>{testingRole===role.role?'Abrindo perfil…':'Visualizar como este perfil'}</small></span><Eye size={16}/></button>)}</div></section>
  <div className="permission-role-grid">{matrix.roles.map(role=>{
   const selected=draft[role.role]||[];
   const roleCatalog=role.role==='STUDENT'?matrix.catalog.filter(item=>item.key==='VIEW_MATERIALS'||item.key==='VIEW_RESULTS'):matrix.catalog;
   return <section className="panel permission-role" key={role.role}><div className="panel-head"><div><h2>{role.label}</h2><p>{role.role==='STUDENT'?'Defina se o aluno pode consultar materiais da própria turma e as próprias notas.':role.editable?'Ajuste as permissões deste perfil.':'Acesso fixo do sistema.'}</p></div><UsersRound size={19} color="#4d7395"/></div>
    <div className="permission-list">{roleCatalog.map(item=><label className={`permission-option ${!role.editable?'locked':''}`} key={item.key}><input type="checkbox" checked={selected.includes(item.key)} disabled={!role.editable} onChange={event=>setDraft(current=>({...current,[role.role]:event.target.checked?[...(current[role.role]||[]),item.key]:(current[role.role]||[]).filter(key=>key!==item.key)}))}/><span><b>{item.label}</b><small>{item.description}</small></span></label>)}</div>
    {role.editable?<button className="primary" disabled={savingRole===role.role} onClick={()=>onSave(role.role,selected)}><Save size={15}/>{savingRole===role.role?'Salvando...':'Salvar permissões'}</button>:<div className="hint permission-locked-note"><LockKeyhole size={16}/> As permissões deste perfil são gerenciadas pelo sistema.</div>}
   </section>;
  })}</div>
 </div>;
}

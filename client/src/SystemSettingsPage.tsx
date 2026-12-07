import { Activity, BrainCircuit, Database, FileSearch, Save, Server, ShieldCheck } from 'lucide-react';

export type AdminSettings={institutionName:string;defaultSemester:string;defaultYear:number;localOcrEnabled:boolean;requireIndependentReview:boolean;updatedAt?:string;updatedById?:string|null};
export type AdminServiceStatus={api:string;database:string;localOcr:string;ai:{provider:string;enabled:boolean}};

export default function SystemSettingsPage({settings,services,saving,onChange,onSave}:{settings:AdminSettings;services:AdminServiceStatus;saving:boolean;onChange:(field:keyof AdminSettings,value:string|number|boolean)=>void;onSave:(event:React.FormEvent)=>void}){
 const status=(value:string)=>value==='connected'||value==='online'||value==='enabled'?'Operacional':value==='disabled'?'Desativado':value;
 return <div className="settings-layout">
  <section className="panel">
   <div className="panel-head"><div><h2>Parâmetros acadêmicos</h2><p>Valores padrão usados nos novos cadastros e no processamento local.</p></div><ShieldCheck size={20} color="#4d8a66"/></div>
   <form className="form-stack settings-form" onSubmit={onSave}>
    <label>Nome da instituição<input value={settings.institutionName} maxLength={120} onChange={e=>onChange('institutionName',e.target.value)} required/></label>
    <div className="two-fields"><label>Semestre padrão<input value={settings.defaultSemester} maxLength={20} onChange={e=>onChange('defaultSemester',e.target.value)} required placeholder="Ex.: 2026/2"/></label><label>Ano padrão<input type="number" min="2000" max="2200" value={settings.defaultYear} onChange={e=>onChange('defaultYear',Number(e.target.value))} required/></label></div>
    <label className="settings-toggle"><span><b>OCR local para provas digitalizadas</b><small>Processa os PDFs no servidor, sem enviar os arquivos a um serviço externo.</small></span><input type="checkbox" checked={settings.localOcrEnabled} onChange={e=>onChange('localOcrEnabled',e.target.checked)}/></label>
    <label className="settings-toggle"><span><b>Exigir revisão independente na aprovação (quatro olhos)</b><small>Impede que o próprio autor aprove sua avaliação (exceto Administrador). Desative apenas em disciplinas sem segundo revisor.</small></span><input type="checkbox" checked={settings.requireIndependentReview} onChange={e=>onChange('requireIndependentReview',e.target.checked)}/></label>
    <div className="settings-save"><button className="primary" disabled={saving}><Save size={16}/>{saving?'Salvando...':'Salvar ajustes'}</button>{settings.updatedAt&&<small>Última atualização: {new Date(settings.updatedAt).toLocaleString('pt-BR')}</small>}</div>
   </form>
  </section>
  <section className="panel"><div className="panel-head"><div><h2>Serviços e integrações</h2><p>Estado observado pelo servidor. Chaves secretas nunca são exibidas nesta tela.</p></div></div>
   <div className="settings-services">
    <Service icon={Server} title="API PIAA" value={status(services.api)}/><Service icon={Database} title="PostgreSQL" value={status(services.database)}/><Service icon={FileSearch} title="OCR local" value={services.localOcr==='enabled'?'Ativado':'Desativado'}/><Service icon={BrainCircuit} title="IA externa" value={services.ai.enabled?`Ativada · ${services.ai.provider}`:'Desligada'}/>
   </div>
   <div className="hint settings-ai-note"><Activity size={17}/><span>A integração de IA permanece desligada por padrão. Para habilitá-la, configure <code>AI_PROVIDER</code>, <code>AI_MODEL</code> e <code>OPENAI_API_KEY</code> em <code>server/.env</code> e reinicie a API. Esta tela não armazena nem revela chaves.</span></div>
  </section>
 </div>;
}

function Service({icon:Icon,title,value}:{icon:typeof Server;title:string;value:string}){return <div className="settings-service"><span className="settings-service-icon"><Icon size={18}/></span><span><b>{title}</b><small>{value}</small></span><i className={value==='Operacional'||value==='Ativado'?'online':'offline'}/></div>}

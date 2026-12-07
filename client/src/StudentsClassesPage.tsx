import { useMemo, useState } from 'react';
import { BookOpen, GraduationCap, Plus, Trash2, Users } from 'lucide-react';
import type { AcademicCourse } from './AcademicStructurePage';

export type AcademicClassRecord = {
  id: string; name: string; courseId: string; periodId: string;
  course: { id: string; name: string }; period: { id: string; label: string };
  subjects: { subject: { id: string; name: string } }[];
  _count: { students: number; assessments: number };
};
export type StudentRecord = {
  id: string; name: string; email: string; matriculation: string; classId: string | null;
  academicClass: { id: string; name: string; course?: { name: string }; period?: { label: string } } | null;
};
export type ClassDraft = { name: string; courseId: string; periodId: string; subjectIds: string[] };
export type StudentDraft = { name: string; email: string; password: string; matriculation: string; classId: string };
type Props = {
  courses: AcademicCourse[]; classes: AcademicClassRecord[]; students: StudentRecord[]; loading: boolean;
  onCreateClass: (draft: ClassDraft) => Promise<void>; onDeleteClass: (item: AcademicClassRecord) => Promise<void>;
  onCreateStudent: (draft: StudentDraft) => Promise<void>;
  onUpdateStudent: (id: string, draft: Omit<StudentDraft, 'password'>) => Promise<void>;
  onDeactivateStudent: (student: StudentRecord) => Promise<void>;
};

export default function StudentsClassesPage({ courses, classes, students, loading, onCreateClass, onDeleteClass, onCreateStudent, onUpdateStudent, onDeactivateStudent }: Props) {
  const [tab, setTab] = useState<'students' | 'classes'>('students');
  const [student, setStudent] = useState<StudentDraft>({ name: '', email: '', password: '', matriculation: '', classId: '' });
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [group, setGroup] = useState<ClassDraft>({ name: '', courseId: '', periodId: '', subjectIds: [] });
  const selectedCourse = courses.find(course => course.id === group.courseId);
  const selectedPeriod = selectedCourse?.periods.find(period => period.id === group.periodId);
  const availableSubjects = useMemo(() => selectedCourse?.subjects.filter(subject => subject.periodId === group.periodId) || [], [selectedCourse, group.periodId]);

  async function submitStudent(event: React.FormEvent) {
    event.preventDefault();
    if (editingStudentId) {
      const { password: _password, ...draft } = student;
      await onUpdateStudent(editingStudentId, draft);
      setEditingStudentId(null);
    } else {
      await onCreateStudent(student);
    }
    setStudent({ name: '', email: '', password: '', matriculation: '', classId: '' });
  }
  async function submitClass(event: React.FormEvent) {
    event.preventDefault();
    await onCreateClass(group);
    setGroup({ name: '', courseId: '', periodId: '', subjectIds: [] });
  }
  function editStudent(item: StudentRecord) {
    setStudent({ name: item.name, email: item.email, password: '', matriculation: item.matriculation, classId: item.classId || '' });
    setEditingStudentId(item.id);
  }

  return <div className="students-classes-page">
    <section className="panel">
      <div className="panel-head">
        <div><h2>Alunos e turmas</h2><p>Cadastre os alunos com matrícula e organize as disciplinas de cada turma.</p></div>
        <span className="tag blue">{students.length} aluno(s) · {classes.length} turma(s)</span>
      </div>
      <div className="mode-switch students-tabs" role="tablist" aria-label="Gerenciamento acadêmico">
        <button type="button" role="tab" aria-selected={tab === 'students'} className={tab === 'students' ? 'active' : ''} onClick={() => setTab('students')}><Users size={15}/> Alunos</button>
        <button type="button" role="tab" aria-selected={tab === 'classes'} className={tab === 'classes' ? 'active' : ''} onClick={() => setTab('classes')}><GraduationCap size={15}/> Turmas</button>
      </div>
    </section>

    {tab === 'students' ? <>
      <section className="panel">
        <div className="panel-head"><div><h2>{editingStudentId ? 'Editar aluno' : 'Cadastrar aluno'}</h2><p>A matrícula identifica o aluno e será usada ao registrar uma prova digitalizada.</p></div></div>
        <form className="form-stack roster-form" onSubmit={submitStudent}>
          <div className="two-fields"><label>Nome completo<input value={student.name} onChange={event => setStudent({ ...student, name: event.target.value })} minLength={2} required placeholder="Ex.: Ana Beatriz Moura"/></label><label>Número da matrícula<input value={student.matriculation} onChange={event => setStudent({ ...student, matriculation: event.target.value })} minLength={3} maxLength={30} required placeholder="Ex.: 2026001001"/></label></div>
          <div className="two-fields"><label>E-mail de acesso<input type="email" value={student.email} onChange={event => setStudent({ ...student, email: event.target.value })} required placeholder="aluno@univc.br"/></label><label>Turma<select value={student.classId} onChange={event => setStudent({ ...student, classId: event.target.value })} required><option value="">Selecione a turma</option>{classes.map(item => <option key={item.id} value={item.id}>{item.course.name} · {item.period.label} · {item.name}</option>)}</select></label></div>
          {!editingStudentId && <label>Senha inicial<input type="password" autoComplete="new-password" value={student.password} onChange={event => setStudent({ ...student, password: event.target.value })} minLength={10} required placeholder="Mínimo de 10 caracteres"/><small className="field-help">O aluno deverá trocar a senha no primeiro acesso.</small></label>}
          <div className="roster-form-actions">{editingStudentId && <button type="button" className="secondary" onClick={() => { setEditingStudentId(null); setStudent({ name: '', email: '', password: '', matriculation: '', classId: '' }); }}>Cancelar edição</button>}<button className="primary" disabled={loading || classes.length === 0}><Plus size={15}/>{editingStudentId ? 'Salvar aluno' : 'Cadastrar aluno'}</button></div>
          {classes.length === 0 && <div className="hint"><GraduationCap size={16}/> Cadastre uma turma na aba “Turmas” antes de vincular alunos.</div>}
        </form>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h2>Alunos cadastrados</h2><p>Use a matrícula e a turma para conferir o vínculo acadêmico.</p></div></div>
        {students.length === 0 ? <div className="empty"><Users size={26}/><b>Nenhum aluno cadastrado</b><p>Cadastre os alunos aqui ou use os seis registros fictícios de demonstração.</p></div> : <div className="roster-list">{students.map(item => <article className="roster-card" key={item.id}><div className="roster-avatar"><GraduationCap size={18}/></div><div className="roster-info"><b>{item.name}</b><span>Matrícula {item.matriculation}</span><small>{item.academicClass ? `${item.academicClass.course?.name || ''} · ${item.academicClass.period?.label || ''} · ${item.academicClass.name}` : 'Sem turma vinculada'} · {item.email}</small></div><div className="roster-actions"><button type="button" className="mini-action" onClick={() => editStudent(item)}>Editar</button><button type="button" className="mini-action danger-action" onClick={() => void onDeactivateStudent(item)}><Trash2 size={13}/> Desativar</button></div></article>)}</div>}
      </section>
    </> : <>
      <section className="panel">
        <div className="panel-head"><div><h2>Cadastrar turma</h2><p>Defina curso, período e ao menos duas disciplinas.</p></div></div>
        <form className="form-stack roster-form" onSubmit={submitClass}>
          <label>Nome da turma<input value={group.name} onChange={event => setGroup({ ...group, name: event.target.value })} minLength={2} required placeholder="Ex.: Turma A"/></label>
          <div className="two-fields"><label>Curso<select value={group.courseId} onChange={event => setGroup({ ...group, courseId: event.target.value, periodId: '', subjectIds: [] })} required><option value="">Selecione o curso</option>{courses.map(course => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label><label>Período<select value={group.periodId} onChange={event => setGroup({ ...group, periodId: event.target.value, subjectIds: [] })} required disabled={!selectedCourse}><option value="">Selecione o período</option>{selectedCourse?.periods.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select></label></div>
          <fieldset className="subject-picker"><legend>Disciplinas da turma <small>Selecione ao menos duas</small></legend>{availableSubjects.length ? <div className="subject-check-grid">{availableSubjects.map(subject => <label key={subject.id}><input type="checkbox" checked={group.subjectIds.includes(subject.id)} onChange={event => setGroup({ ...group, subjectIds: event.target.checked ? [...group.subjectIds, subject.id] : group.subjectIds.filter(id => id !== subject.id) })}/><span><BookOpen size={15}/>{subject.name}</span></label>)}</div> : <p className="muted">Selecione um curso e período com disciplinas cadastradas.</p>}</fieldset>
          <div className="roster-form-actions"><button className="primary" disabled={loading || group.subjectIds.length < 2}><Plus size={15}/> Cadastrar turma</button></div>
        </form>
      </section>
      <section className="panel">
        <div className="panel-head"><div><h2>Turmas cadastradas</h2><p>Cada turma concentra seus alunos, disciplinas e avaliações.</p></div></div>
        {classes.length === 0 ? <div className="empty"><GraduationCap size={26}/><b>Nenhuma turma cadastrada</b><p>Cadastre a primeira turma acima.</p></div> : <div className="class-grid">{classes.map(item => <article className="class-card" key={item.id}><div className="class-card-title"><div><span className="role-avatar"><GraduationCap size={18}/></span><b>{item.name}</b></div><button type="button" className="mini-action danger-action" onClick={() => void onDeleteClass(item)} disabled={item._count.students > 0 || item._count.assessments > 0} aria-label={`Remover turma ${item.name}`}><Trash2 size={14}/> Remover</button></div><p>{item.course.name} · {item.period.label}</p><div className="class-subject-list">{item.subjects.map(link => <span className="tag blue" key={link.subject.id}><BookOpen size={12}/>{link.subject.name}</span>)}</div><small>{item._count.students} aluno(s) · {item._count.assessments} avaliação(ões)</small></article>)}</div>}
      </section>
    </>}
  </div>;
}

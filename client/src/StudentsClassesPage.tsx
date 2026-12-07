import { useEffect, useMemo, useState } from 'react';
import { BookOpen, GraduationCap, Plus, Search, Trash2, Users, X } from 'lucide-react';
import ModalDialog from './ModalDialog';
import PaginatedList, { type PageResult } from './PaginatedList';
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
type Query = { page: number; search: string; classId?: string; courseId?: string };
type Props = {
  courses: AcademicCourse[]; classes: AcademicClassRecord[]; students: StudentRecord[]; loading: boolean;
  onQueryClasses: (query: Query) => Promise<PageResult<AcademicClassRecord>>;
  onQueryStudents: (query: Query) => Promise<PageResult<StudentRecord>>;
  onCreateClass: (draft: ClassDraft) => Promise<void>; onDeleteClass: (item: AcademicClassRecord) => Promise<void>;
  onCreateStudent: (draft: StudentDraft) => Promise<void>;
  onUpdateStudent: (id: string, draft: Omit<StudentDraft, 'password'>) => Promise<void>;
  onDeactivateStudent: (student: StudentRecord) => Promise<void>;
};
const emptyPage = <T,>(): PageResult<T> => ({ items: [], total: 0, page: 1, pageSize: 10, totalPages: 0 });

export default function StudentsClassesPage({ courses, classes, students, loading, onQueryClasses, onQueryStudents, onCreateClass, onDeleteClass, onCreateStudent, onUpdateStudent, onDeactivateStudent }: Props) {
  const [tab, setTab] = useState<'students' | 'classes'>('students');
  const [studentQuery, setStudentQuery] = useState<Query>({ page: 1, search: '' });
  const [classQuery, setClassQuery] = useState<Query>({ page: 1, search: '' });
  const [studentPage, setStudentPage] = useState<PageResult<StudentRecord>>({ ...emptyPage<StudentRecord>(), items: students });
  const [classPage, setClassPage] = useState<PageResult<AcademicClassRecord>>({ ...emptyPage<AcademicClassRecord>(), items: classes });
  const [listLoading, setListLoading] = useState(false);
  const [modal, setModal] = useState<'student' | 'class' | null>(null);
  const [student, setStudent] = useState<StudentDraft>({ name: '', email: '', password: '', matriculation: '', classId: '' });
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [group, setGroup] = useState<ClassDraft>({ name: '', courseId: '', periodId: '', subjectIds: [] });
  const selectedCourse = courses.find(course => course.id === group.courseId);
  const availableSubjects = useMemo(() => selectedCourse?.subjects.filter(subject => subject.periodId === group.periodId) || [], [selectedCourse, group.periodId]);

  async function refreshStudents(query = studentQuery) {
    setListLoading(true);
    try { setStudentPage(await onQueryStudents(query)); } finally { setListLoading(false); }
  }
  async function refreshClasses(query = classQuery) {
    setListLoading(true);
    try { setClassPage(await onQueryClasses(query)); } finally { setListLoading(false); }
  }
  useEffect(() => { const timer = window.setTimeout(() => { void refreshStudents(studentQuery); }, studentQuery.search ? 250 : 0); return () => window.clearTimeout(timer); }, [studentQuery]);
  useEffect(() => { const timer = window.setTimeout(() => { void refreshClasses(classQuery); }, classQuery.search ? 250 : 0); return () => window.clearTimeout(timer); }, [classQuery]);

  async function submitStudent(event: React.FormEvent) {
    event.preventDefault();
    if (editingStudentId) {
      const { password: _password, ...draft } = student;
      await onUpdateStudent(editingStudentId, draft);
    } else await onCreateStudent(student);
    setStudent({ name: '', email: '', password: '', matriculation: '', classId: '' }); setEditingStudentId(null); setModal(null); await refreshStudents();
  }
  async function submitClass(event: React.FormEvent) {
    event.preventDefault(); await onCreateClass(group); setGroup({ name: '', courseId: '', periodId: '', subjectIds: [] }); setModal(null); await refreshClasses();
  }
  function editStudent(item: StudentRecord) {
    setStudent({ name: item.name, email: item.email, password: '', matriculation: item.matriculation, classId: item.classId || '' }); setEditingStudentId(item.id); setModal('student');
  }
  function newStudent() { setEditingStudentId(null); setStudent({ name: '', email: '', password: '', matriculation: '', classId: '' }); setModal('student'); }

  return <div className="students-classes-page">
    <section className="panel students-overview-panel">
      <div className="students-toolbar"><div className="mode-switch students-tabs" role="tablist" aria-label="Gerenciamento acadêmico">
        <button type="button" role="tab" aria-selected={tab === 'students'} className={tab === 'students' ? 'active' : ''} onClick={() => setTab('students')}><Users size={16}/> Alunos <span>{studentPage.total}</span></button>
        <button type="button" role="tab" aria-selected={tab === 'classes'} className={tab === 'classes' ? 'active' : ''} onClick={() => setTab('classes')}><GraduationCap size={16}/> Turmas <span>{classPage.total}</span></button>
      </div>
      <button type="button" className="primary" onClick={() => tab === 'students' ? newStudent() : setModal('class')}><Plus size={16}/>{tab === 'students' ? 'Novo aluno' : 'Nova turma'}</button></div>
    </section>

    {tab === 'students' ? <section className="panel paginated-roster-panel">
      <PaginatedList search={studentQuery.search} searchPlaceholder="Buscar aluno, e-mail ou matrícula..." onSearch={search => setStudentQuery({ ...studentQuery, search, page: 1 })} page={studentPage.page} total={studentPage.total} totalPages={studentPage.totalPages} onPage={page => setStudentQuery({ ...studentQuery, page })} loading={listLoading} empty={<div className="empty"><Users size={27}/><b>Nenhum aluno encontrado</b><p>Ajuste a pesquisa ou cadastre um aluno.</p></div>} filters={<select aria-label="Filtrar por curso" value={studentQuery.courseId || ''} onChange={event => setStudentQuery({ ...studentQuery, courseId: event.target.value || undefined, page: 1 })}><option value="">Todos os cursos</option>{courses.map(course => <option key={course.id} value={course.id}>{course.name}</option>)}</select>}>
        <div className="roster-list">{studentPage.items.slice(0, 10).map(item => <article className="roster-card" key={item.id}><div className="roster-avatar"><GraduationCap size={19}/></div><div className="roster-info"><b>{item.name}</b><span>Matrícula {item.matriculation}</span><small>{item.academicClass ? `${item.academicClass.course?.name || ''} · ${item.academicClass.period?.label || ''} · ${item.academicClass.name}` : 'Sem turma vinculada'} · {item.email}</small></div><div className="roster-actions"><button type="button" className="mini-action" onClick={() => editStudent(item)}>Editar</button><button type="button" className="mini-action danger-action" onClick={async () => { await onDeactivateStudent(item); await refreshStudents(); }}><Trash2 size={14}/> Desativar</button></div></article>)}</div>
      </PaginatedList>
    </section> : <section className="panel paginated-roster-panel">
      <PaginatedList search={classQuery.search} searchPlaceholder="Buscar turma, curso ou período..." onSearch={search => setClassQuery({ ...classQuery, search, page: 1 })} page={classPage.page} total={classPage.total} totalPages={classPage.totalPages} onPage={page => setClassQuery({ ...classQuery, page })} loading={listLoading} empty={<div className="empty"><GraduationCap size={27}/><b>Nenhuma turma encontrada</b><p>Ajuste a pesquisa ou cadastre uma turma.</p></div>} filters={<select aria-label="Filtrar por curso" value={classQuery.courseId || ''} onChange={event => setClassQuery({ ...classQuery, courseId: event.target.value || undefined, page: 1 })}><option value="">Todos os cursos</option>{courses.map(course => <option key={course.id} value={course.id}>{course.name}</option>)}</select>}>
        <div className="class-grid">{classPage.items.slice(0, 10).map(item => <article className="class-card" key={item.id}><div className="class-card-title"><div><span className="role-avatar"><GraduationCap size={18}/></span><b>{item.name}</b></div><button type="button" className="mini-action danger-action" onClick={async () => { await onDeleteClass(item); await refreshClasses(); }} disabled={item._count.students > 0 || item._count.assessments > 0} aria-label={`Remover turma ${item.name}`}><Trash2 size={14}/> Remover</button></div><p>{item.course.name} · {item.period.label}</p><div className="class-subject-list">{item.subjects.map(link => <span className="tag blue" key={link.subject.id}><BookOpen size={13}/>{link.subject.name}</span>)}</div><small>{item._count.students} aluno(s) · {item._count.assessments} avaliação(ões)</small></article>)}</div>
      </PaginatedList>
    </section>}

    {modal === 'student' && <ModalDialog labelledBy="roster-modal-title" maxWidth={650} onClose={() => setModal(null)}><div className="modal-head"><div><div className="eyebrow">GESTÃO ACADÊMICA</div><h2 id="roster-modal-title">{editingStudentId ? 'Editar aluno' : 'Cadastrar aluno'}</h2></div><button type="button" className="icon-btn" aria-label="Fechar" onClick={() => setModal(null)}><X/></button></div><form className="modal-form" onSubmit={submitStudent}><div className="modal-body form-stack">
      <p className="muted">A matrícula identifica o aluno e será usada ao registrar uma prova digitalizada.</p><div className="two-fields"><label>Nome completo<input value={student.name} onChange={event => setStudent({ ...student, name: event.target.value })} minLength={2} required placeholder="Ex.: Ana Beatriz Moura"/></label><label>Número da matrícula<input value={student.matriculation} onChange={event => setStudent({ ...student, matriculation: event.target.value })} minLength={3} maxLength={30} required placeholder="Ex.: 2026001001"/></label></div>
      <div className="two-fields"><label>E-mail de acesso<input type="email" value={student.email} onChange={event => setStudent({ ...student, email: event.target.value })} required placeholder="aluno@univc.br"/></label><label>Turma<select value={student.classId} onChange={event => setStudent({ ...student, classId: event.target.value })} required><option value="">Selecione a turma</option>{classes.map(item => <option key={item.id} value={item.id}>{item.course.name} · {item.period.label} · {item.name}</option>)}</select></label></div>
      {!editingStudentId && <label>Senha inicial<input type="password" autoComplete="new-password" value={student.password} onChange={event => setStudent({ ...student, password: event.target.value })} minLength={10} required placeholder="Mínimo de 10 caracteres"/><small className="field-help">O aluno deverá trocar a senha no primeiro acesso.</small></label>}
      {classes.length === 0 && <div className="hint"><GraduationCap size={16}/> Cadastre uma turma antes de vincular alunos.</div>}
    </div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setModal(null)}>Cancelar</button><button className="primary" disabled={loading || classes.length === 0}><Plus size={15}/>{editingStudentId ? 'Salvar aluno' : 'Cadastrar aluno'}</button></div></form></ModalDialog>}

    {modal === 'class' && <ModalDialog labelledBy="roster-modal-title" maxWidth={700} onClose={() => setModal(null)}><div className="modal-head"><div><div className="eyebrow">GESTÃO ACADÊMICA</div><h2 id="roster-modal-title">Cadastrar turma</h2></div><button type="button" className="icon-btn" aria-label="Fechar" onClick={() => setModal(null)}><X/></button></div><form className="modal-form" onSubmit={submitClass}><div className="modal-body form-stack"><p className="muted">Defina curso, período e ao menos duas disciplinas para organizar a turma.</p>
      <label>Nome da turma<input value={group.name} onChange={event => setGroup({ ...group, name: event.target.value })} minLength={2} required placeholder="Ex.: Turma A"/></label><div className="two-fields"><label>Curso<select value={group.courseId} onChange={event => setGroup({ ...group, courseId: event.target.value, periodId: '', subjectIds: [] })} required><option value="">Selecione o curso</option>{courses.map(course => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label><label>Período<select value={group.periodId} onChange={event => setGroup({ ...group, periodId: event.target.value, subjectIds: [] })} required disabled={!selectedCourse}><option value="">Selecione o período</option>{selectedCourse?.periods.map(period => <option key={period.id} value={period.id}>{period.label}</option>)}</select></label></div>
      <fieldset className="subject-picker"><legend>Disciplinas da turma <small>Selecione ao menos duas</small></legend>{availableSubjects.length ? <div className="subject-check-grid">{availableSubjects.map(subject => <label key={subject.id}><input type="checkbox" checked={group.subjectIds.includes(subject.id)} onChange={event => setGroup({ ...group, subjectIds: event.target.checked ? [...group.subjectIds, subject.id] : group.subjectIds.filter(id => id !== subject.id) })}/><span><BookOpen size={15}/>{subject.name}</span></label>)}</div> : <p className="muted">Selecione um curso e período com disciplinas cadastradas.</p>}</fieldset>
    </div><div className="modal-actions"><button type="button" className="secondary" onClick={() => setModal(null)}>Cancelar</button><button className="primary" disabled={loading || group.subjectIds.length < 2}><Plus size={15}/> Cadastrar turma</button></div></form></ModalDialog>}
  </div>;
}

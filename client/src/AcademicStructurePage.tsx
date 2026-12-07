import { useState } from 'react';
import { BookOpen, FileSpreadsheet, FolderTree, Pencil, Plus, Trash2, Upload } from 'lucide-react';

export type AcademicSubject = {
  id: string;
  name: string;
  courseId: string;
  periodId: string;
  _count?: { contents: number; assessments: number };
};

export type AcademicPeriod = {
  id: string;
  label: string;
  courseId: string;
};

export type AcademicCourse = {
  id: string;
  name: string;
  periods: AcademicPeriod[];
  subjects: AcademicSubject[];
};

type AcademicStructurePageProps = {
  courses: AcademicCourse[];
  loading: boolean;
  onCreateCourse: (name: string) => Promise<void>;
  onRenameCourse: (id: string, name: string) => Promise<void>;
  onDeleteCourse: (course: AcademicCourse) => Promise<void>;
  onCreatePeriod: (courseId: string, label: string) => Promise<void>;
  onRenamePeriod: (id: string, label: string) => Promise<void>;
  onDeletePeriod: (period: AcademicPeriod) => Promise<void>;
  onCreateSubject: (courseId: string, periodId: string, name: string) => Promise<void>;
  onRenameSubject: (id: string, name: string) => Promise<void>;
  onDeleteSubject: (subject: AcademicSubject) => Promise<void>;
  onImportCsv: (csvText: string) => Promise<void>;
};

export default function AcademicStructurePage({
  courses,
  loading,
  onCreateCourse,
  onRenameCourse,
  onDeleteCourse,
  onCreatePeriod,
  onRenamePeriod,
  onDeletePeriod,
  onCreateSubject,
  onRenameSubject,
  onDeleteSubject,
  onImportCsv,
}: AcademicStructurePageProps) {
  const [newCourseName, setNewCourseName] = useState('');
  const [periodDrafts, setPeriodDrafts] = useState<Record<string, string>>({});
  const [subjectDrafts, setSubjectDrafts] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<{ kind: 'course' | 'period' | 'subject'; id: string; value: string } | null>(null);
  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState('curso;periodo;disciplina\n');

  async function submitNewCourse(event: React.FormEvent) {
    event.preventDefault();
    if (!newCourseName.trim()) return;
    await onCreateCourse(newCourseName.trim());
    setNewCourseName('');
  }

  async function submitEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing || !editing.value.trim()) return;
    if (editing.kind === 'course') await onRenameCourse(editing.id, editing.value.trim());
    else if (editing.kind === 'period') await onRenamePeriod(editing.id, editing.value.trim());
    else await onRenameSubject(editing.id, editing.value.trim());
    setEditing(null);
  }

  return (
    <div className="structure-layout">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Estrutura acadêmica</h2>
            <p>Gerencie a árvore de cursos, períodos e disciplinas ou importe a matriz curricular via CSV.</p>
          </div>
          <button type="button" className="secondary" onClick={() => setShowCsv(v => !v)}>
            <FileSpreadsheet size={15} /> {showCsv ? 'Ocultar importação CSV' : 'Importar CSV'}
          </button>
        </div>

        <form className="inline-add-form" onSubmit={submitNewCourse}>
          <input
            value={newCourseName}
            onChange={e => setNewCourseName(e.target.value)}
            placeholder="Nome do novo curso (ex.: Engenharia de Software)"
            minLength={2}
            required
          />
          <button className="primary" disabled={loading}>
            <Plus size={16} /> Criar curso
          </button>
        </form>

        {showCsv && (
          <form
            className="form-stack csv-import-box"
            onSubmit={async e => {
              e.preventDefault();
              await onImportCsv(csvText);
              setShowCsv(false);
            }}
          >
            <label>
              Matriz curricular em CSV (`curso;periodo;disciplina`)
              <textarea
                value={csvText}
                onChange={e => setCsvText(e.target.value)}
                rows={5}
                placeholder="Análise e Desenvolvimento de Sistemas;2º período;Banco de Dados I"
                required
              />
            </label>
            <div className="csv-import-actions">
              <label className="secondary csv-file-label">
                <Upload size={14} /> Carregar arquivo .csv
                <input
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  hidden
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (file) setCsvText(await file.text());
                  }}
                />
              </label>
              <button className="primary" disabled={loading}>
                Importar estrutura
              </button>
            </div>
          </form>
        )}
      </section>

      {courses.length === 0 ? (
        <section className="panel">
          <div className="empty">
            <FolderTree size={28} />
            <b>Nenhum curso cadastrado</b>
            <p>Adicione o primeiro curso acima ou importe um arquivo CSV para montar a grade.</p>
          </div>
        </section>
      ) : (
        courses.map(course => (
          <section className="panel course-tree-card" key={course.id}>
            <div className="course-tree-head">
              {editing?.kind === 'course' && editing.id === course.id ? (
                <form className="inline-add-form" onSubmit={submitEdit}>
                  <input value={editing.value} onChange={e => setEditing({ ...editing, value: e.target.value })} required />
                  <button className="primary" type="submit">Salvar</button>
                  <button className="secondary" type="button" onClick={() => setEditing(null)}>Cancelar</button>
                </form>
              ) : (
                <div>
                  <h3>{course.name}</h3>
                  <small className="muted">
                    {course.periods.length} período(s) · {course.subjects.length} disciplina(s)
                  </small>
                </div>
              )}
              <div className="assessment-actions">
                <button
                  type="button"
                  className="mini-action"
                  onClick={() => setEditing({ kind: 'course', id: course.id, value: course.name })}
                >
                  <Pencil size={13} /> Renomear
                </button>
                <button
                  type="button"
                  className="mini-action danger-action"
                  onClick={() => void onDeleteCourse(course)}
                >
                  <Trash2 size={13} /> Excluir curso
                </button>
              </div>
            </div>

            <form
              className="inline-add-form compact"
              onSubmit={async e => {
                e.preventDefault();
                const label = (periodDrafts[course.id] || '').trim();
                if (!label) return;
                await onCreatePeriod(course.id, label);
                setPeriodDrafts({ ...periodDrafts, [course.id]: '' });
              }}
            >
              <input
                value={periodDrafts[course.id] || ''}
                onChange={e => setPeriodDrafts({ ...periodDrafts, [course.id]: e.target.value })}
                placeholder="Novo período neste curso (ex.: 2º período)"
                required
              />
              <button className="secondary" type="submit" disabled={loading}>
                <Plus size={14} /> Adicionar período
              </button>
            </form>

            <div className="period-tree-list">
              {course.periods.map(period => {
                const periodSubjects = course.subjects.filter(subject => subject.periodId === period.id);
                return (
                  <div className="period-tree-box" key={period.id}>
                    <div className="period-tree-head">
                      {editing?.kind === 'period' && editing.id === period.id ? (
                        <form className="inline-add-form compact" onSubmit={submitEdit}>
                          <input value={editing.value} onChange={e => setEditing({ ...editing, value: e.target.value })} required />
                          <button className="primary" type="submit">Salvar</button>
                          <button className="secondary" type="button" onClick={() => setEditing(null)}>Cancelar</button>
                        </form>
                      ) : (
                        <b>{period.label}</b>
                      )}
                      <div className="assessment-actions">
                        <button
                          type="button"
                          className="mini-action"
                          onClick={() => setEditing({ kind: 'period', id: period.id, value: period.label })}
                        >
                          <Pencil size={12} /> Editar
                        </button>
                        <button
                          type="button"
                          className="mini-action danger-action"
                          onClick={() => void onDeletePeriod(period)}
                        >
                          <Trash2 size={12} /> Remover
                        </button>
                      </div>
                    </div>

                    <div className="subject-tree-list">
                      {periodSubjects.length === 0 ? (
                        <small className="muted">Nenhuma disciplina cadastrada neste período.</small>
                      ) : (
                        periodSubjects.map(subject => (
                          <div className="subject-tree-row" key={subject.id}>
                            {editing?.kind === 'subject' && editing.id === subject.id ? (
                              <form className="inline-add-form compact" onSubmit={submitEdit}>
                                <input value={editing.value} onChange={e => setEditing({ ...editing, value: e.target.value })} required />
                                <button className="primary" type="submit">Salvar</button>
                                <button className="secondary" type="button" onClick={() => setEditing(null)}>Cancelar</button>
                              </form>
                            ) : (
                              <span className="subject-tree-label">
                                <BookOpen size={14} />
                                <span>{subject.name}</span>
                                {subject._count && (
                                  <small className="muted">
                                    ({subject._count.contents} mat. · {subject._count.assessments} aval.)
                                  </small>
                                )}
                              </span>
                            )}
                            <div className="assessment-actions">
                              <button
                                type="button"
                                className="mini-action"
                                onClick={() => setEditing({ kind: 'subject', id: subject.id, value: subject.name })}
                              >
                                <Pencil size={12} /> Renomear
                              </button>
                              <button
                                type="button"
                                className="mini-action danger-action"
                                onClick={() => void onDeleteSubject(subject)}
                              >
                                <Trash2 size={12} /> Remover
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <form
                      className="inline-add-form compact"
                      onSubmit={async e => {
                        e.preventDefault();
                        const name = (subjectDrafts[period.id] || '').trim();
                        if (!name) return;
                        await onCreateSubject(course.id, period.id, name);
                        setSubjectDrafts({ ...subjectDrafts, [period.id]: '' });
                      }}
                    >
                      <input
                        value={subjectDrafts[period.id] || ''}
                        onChange={e => setSubjectDrafts({ ...subjectDrafts, [period.id]: e.target.value })}
                        placeholder="Adicionar disciplina neste período..."
                        minLength={2}
                        required
                      />
                      <button className="secondary" type="submit" disabled={loading}>
                        <Plus size={14} /> Nova disciplina
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

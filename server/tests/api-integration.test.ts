import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { app, prisma } from '../src/index.js';

describe('API integration & RBAC', () => {
  let server: Server;
  let baseUrl = '';

  before(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as { port: number };
        baseUrl = `http://127.0.0.1:${addr.port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve())));
    await prisma.$disconnect();
  });

  async function loginAs(email: string, password: string) {
    const res = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200, `Login falhou para ${email}`);
    return res.json() as Promise<{ token: string; user: { id: string; role: string; permissions: string[] } }>;
  }

  it('responde healthcheck publico e bloqueia rotas protegidas sem token (401)', async () => {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    const unauth = await fetch(`${baseUrl}/dashboard`);
    assert.equal(unauth.status, 401);
  });

  it('isola perfil STUDENT (403) e oculta gabarito/sugestoes para APOIO', async () => {
    const student = await loginAs('TesteAluno', 'TesteAluno123');
    const dashRes = await fetch(`${baseUrl}/dashboard`, {
      headers: { Authorization: `Bearer ${student.token}` },
    });
    assert.equal(dashRes.status, 403);

    const apoio = await loginAs('TesteApoio', 'TesteApoio123');
    const assessments = (await (
      await fetch(`${baseUrl}/assessments`, { headers: { Authorization: `Bearer ${apoio.token}` } })
    ).json()) as Array<{ questions: Array<{ answerKey: string | null; rubric: string | null; options: Array<{ isCorrect?: boolean }> }> }>;

    assert.ok(assessments.length > 0);
    for (const assessment of assessments) {
      for (const question of assessment.questions) {
        assert.equal(question.answerKey, null);
        assert.equal(question.rubric, null);
        for (const opt of question.options) {
          assert.equal(opt.isCorrect, undefined);
        }
      }
    }

    const submissions = (await (
      await fetch(`${baseUrl}/submissions`, { headers: { Authorization: `Bearer ${apoio.token}` } })
    ).json()) as Array<{ answers: Array<{ suggestedScore: number | null; feedback: string | null }> }>;
    for (const sub of submissions) {
      for (const ans of sub.answers) {
        assert.equal(ans.suggestedScore, null);
        assert.equal(ans.feedback, null);
      }
    }
  });

  it('impede professor de listar materiais de outro autor', async () => {
    const admin = await loginAs('Teste', 'TesteAdmin12');
    const prof = await loginAs('TesteProfessor', 'TesteProf123');
    const subjects = (await (
      await fetch(`${baseUrl}/subjects`, { headers: { Authorization: `Bearer ${admin.token}` } })
    ).json()) as Array<{ id: string }>;

    const fd = new FormData();
    fd.append('title', 'MATERIAL EXCLUSIVO ADMIN TESTE');
    fd.append('subjectId', subjects[0].id);
    const createdRes = await fetch(`${baseUrl}/contents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${admin.token}` },
      body: fd,
    });
    assert.equal(createdRes.status, 201);
    const created = (await createdRes.json()) as { id: string };

    try {
      const profContents = (await (
        await fetch(`${baseUrl}/contents`, { headers: { Authorization: `Bearer ${prof.token}` } })
      ).json()) as Array<{ id: string }>;
      assert.ok(!profContents.some(c => c.id === created.id));
    } finally {
      await fetch(`${baseUrl}/contents/${created.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${admin.token}` },
      });
    }
  });

  it('permite COORDENADOR ver gabarito (RN-04) e bloqueia auto-aprovacao pelo autor (RN-05)', async () => {
    const coord = await loginAs('TesteCoordenador', 'TesteCoord123');
    const prof = await loginAs('TesteProfessor', 'TesteProf123');
    const admin = await loginAs('Teste', 'TesteAdmin12');

    const coordAssessments = (await (
      await fetch(`${baseUrl}/assessments`, { headers: { Authorization: `Bearer ${coord.token}` } })
    ).json()) as Array<{ id: string; status: string; professorId: string; questions: Array<{ type: string; answerKey: string | null }> }>;
    const hasObjectiveKey = coordAssessments.some(a =>
      a.questions.some(q => q.type === 'OBJECTIVE' && q.answerKey !== null),
    );
    assert.ok(hasObjectiveKey, 'COORDENADOR deveria enxergar o gabarito com VIEW_ANSWER_KEY');

    const subjects = (await (
      await fetch(`${baseUrl}/subjects`, { headers: { Authorization: `Bearer ${prof.token}` } })
    ).json()) as Array<{ id: string }>;
    const created = (await (
      await fetch(`${baseUrl}/assessments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'TEMP RN05 QUATRO OLHOS',
          subjectId: subjects[0].id,
          semester: '2026/2',
          year: 2026,
          questions: [{ statement: 'Pergunta de teste RN-05?', type: 'ESSAY', points: 5, rubric: 'Critério.' }],
        }),
      })
    ).json()) as { id: string };

    try {
      const selfApprove = await fetch(`${baseUrl}/assessments/${created.id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      assert.equal(selfApprove.status, 403, 'Autor nao deve auto-aprovar quando requireIndependentReview=true');

      const coordApprove = await fetch(`${baseUrl}/assessments/${created.id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${coord.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'APPROVED' }),
      });
      assert.equal(coordApprove.status, 200, 'Coordenador deve conseguir aprovar a prova de outro autor');
    } finally {
      await fetch(`${baseUrl}/assessments/${created.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${admin.token}` },
      });
    }
  });

  it('permite editar avaliacao devolvida para rascunho e bloqueia edicao apos aprovacao (RN-01)', async () => {
    const prof = await loginAs('TesteProfessor', 'TesteProf123');
    const coord = await loginAs('TesteCoordenador', 'TesteCoord123');
    const admin = await loginAs('Teste', 'TesteAdmin12');
    const subjects = (await (
      await fetch(`${baseUrl}/subjects`, { headers: { Authorization: `Bearer ${prof.token}` } })
    ).json()) as Array<{ id: string }>;

    const created = (await (
      await fetch(`${baseUrl}/assessments`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'TEMP RN01 V1',
          subjectId: subjects[0].id,
          semester: '2026/2',
          year: 2026,
          questions: [{ statement: 'Enunciado inicial?', type: 'ESSAY', points: 4, rubric: 'Rubrica 1' }],
        }),
      })
    ).json()) as { id: string };

    try {
      const returned = await fetch(`${baseUrl}/assessments/${created.id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${coord.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'DRAFT', reviewNotes: 'Adicionar segunda questao.' }),
      });
      assert.equal(returned.status, 200);

      const edited = await fetch(`${baseUrl}/assessments/${created.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'TEMP RN01 V2 AJUSTADA',
          subjectId: subjects[0].id,
          semester: '2026/2',
          year: 2026,
          status: 'PENDING_REVIEW',
          questions: [
            { statement: 'Enunciado ajustado?', type: 'ESSAY', points: 5, rubric: 'Rubrica 2' },
            {
              statement: 'Questao objetiva nova?',
              type: 'OBJECTIVE',
              points: 5,
              answerKey: 'C',
              options: [
                { text: 'Op A', isCorrect: false },
                { text: 'Op B', isCorrect: false },
                { text: 'Op C', isCorrect: true },
                { text: 'Op D', isCorrect: false },
              ],
            },
          ],
        }),
      });
      assert.equal(edited.status, 200);
      const editedBody = (await edited.json()) as { title: string; status: string; questions: unknown[] };
      assert.equal(editedBody.title, 'TEMP RN01 V2 AJUSTADA');
      assert.equal(editedBody.status, 'PENDING_REVIEW');
      assert.equal(editedBody.questions.length, 2);

      await fetch(`${baseUrl}/assessments/${created.id}/status`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${coord.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'APPROVED' }),
      });

      const blockedEdit = await fetch(`${baseUrl}/assessments/${created.id}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'TEMP TENTATIVA POS APROVACAO',
          subjectId: subjects[0].id,
          semester: '2026/2',
          year: 2026,
          questions: [{ statement: 'Nao deve aceitar?', type: 'ESSAY', points: 5 }],
        }),
      });
      assert.equal(blockedEdit.status, 409);
    } finally {
      await fetch(`${baseUrl}/assessments/${created.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${admin.token}` },
      });
    }
  });

  it('bloqueia digitalizacao duplicada sem flag de substituicao (RN-06) e valida curso-periodo na disciplina (RN-12)', async () => {
    const apoio = await loginAs('TesteApoio', 'TesteApoio123');
    const admin = await loginAs('Teste', 'TesteAdmin12');

    const courses = (await (
      await fetch(`${baseUrl}/courses`, { headers: { Authorization: `Bearer ${admin.token}` } })
    ).json()) as Array<{ id: string; periods: Array<{ id: string }> }>;
    const tempCourse = (await (
      await fetch(`${baseUrl}/courses`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: `Curso Teste RN12 ${Date.now()}` }),
      })
    ).json()) as { id: string };

    try {
      const mismatchedSubject = await fetch(`${baseUrl}/subjects`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Disciplina Inconsistente',
          courseId: tempCourse.id,
          periodId: courses[0].periods[0].id,
        }),
      });
      assert.equal(mismatchedSubject.status, 400);
    } finally {
      await prisma.course.delete({ where: { id: tempCourse.id } });
    }

    const assessments = (await (
      await fetch(`${baseUrl}/assessments`, { headers: { Authorization: `Bearer ${apoio.token}` } })
    ).json()) as Array<{ id: string; status: string }>;
    const sent = assessments.find(a => a.status === 'SENT_TO_SUPPORT')!;
    const sentAssessment = await prisma.assessment.findUnique({ where: { id: sent.id }, select: { classId: true } });
    const enrolledStudent = await prisma.user.findFirst({
      where: {
        role: 'STUDENT',
        active: true,
        ...(sentAssessment?.classId ? { classId: sentAssessment.classId } : {}),
      },
      select: { matriculation: true },
    });
    const studentCode = enrolledStudent?.matriculation;
    assert.ok(studentCode, 'A avaliação enviada ao apoio deve ter um aluno matriculado para o teste.');

    const minimalPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
    );
    const makeFd = (replaceExisting = false) => {
      const fd = new FormData();
      fd.append('file', new Blob([minimalPdf], { type: 'application/pdf' }), 'scan.pdf');
      fd.append('studentCode', studentCode);
      if (replaceExisting) fd.append('replaceExisting', 'true');
      return fd;
    };

    const first = await fetch(`${baseUrl}/assessments/${sent.id}/submissions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apoio.token}` },
      body: makeFd(false),
    });
    assert.equal(first.status, 201);
    let currentId = ((await first.json()) as { id: string }).id;

    try {
      const duplicate = await fetch(`${baseUrl}/assessments/${sent.id}/submissions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apoio.token}` },
        body: makeFd(false),
      });
      assert.equal(duplicate.status, 409);

      const replaced = await fetch(`${baseUrl}/assessments/${sent.id}/submissions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apoio.token}` },
        body: makeFd(true),
      });
      assert.equal(replaced.status, 201);
      currentId = ((await replaced.json()) as { id: string }).id;
    } finally {
      await fetch(`${baseUrl}/submissions/${currentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${admin.token}` },
      });
    }
  });

  it('permite CRUD completo da estrutura academica, importacao CSV e bloqueia exclusao com vinculos (UX-04)', async () => {
    const admin = await loginAs('Teste', 'TesteAdmin12');
    const headers = { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' };
    const courseName = `Curso CSV Teste ${Date.now()}`;

    const csvRes = await fetch(`${baseUrl}/courses/import-csv`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        csv: `curso;periodo;disciplina\n${courseName};1º período;Algoritmos I\n${courseName};2º período;Estrutura de Dados`,
      }),
    });
    assert.equal(csvRes.status, 201);

    const courses = (await (await fetch(`${baseUrl}/courses`, { headers })).json()) as Array<{
      id: string;
      name: string;
      periods: Array<{ id: string }>;
      subjects: Array<{ id: string; _count: { contents: number; assessments: number } }>;
    }>;
    const imported = courses.find(c => c.name === courseName)!;
    assert.ok(imported);
    assert.equal(imported.periods.length, 2);
    assert.equal(imported.subjects.length, 2);

    const renameRes = await fetch(`${baseUrl}/courses/${imported.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ name: `${courseName} Renomeado` }),
    });
    assert.equal(renameRes.status, 200);

    const linkedCourse = courses.find(c => c.subjects.some(s => s._count.contents > 0 || s._count.assessments > 0))!;
    const blockedDelete = await fetch(`${baseUrl}/courses/${linkedCourse.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${admin.token}` },
    });
    assert.equal(blockedDelete.status, 409);

    const cleanDelete = await fetch(`${baseUrl}/courses/${imported.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${admin.token}` },
    });
    assert.equal(cleanDelete.status, 200);
  });

  it('exige justificativa para retificar nota ja fechada e grava historico GradeChange (RN-08)', async () => {
    const apoio = await loginAs('TesteApoio', 'TesteApoio123');
    const prof = await loginAs('TesteProfessor', 'TesteProf123');
    const admin = await loginAs('Teste', 'TesteAdmin12');

    const assessments = (await (
      await fetch(`${baseUrl}/assessments`, { headers: { Authorization: `Bearer ${apoio.token}` } })
    ).json()) as Array<{ id: string; status: string }>;
    const sent = assessments.find(a => a.status === 'SENT_TO_SUPPORT')!;
    const sentAssessment = await prisma.assessment.findUnique({ where: { id: sent.id }, select: { classId: true } });
    const enrolledStudent = await prisma.user.findFirst({
      where: {
        role: 'STUDENT',
        active: true,
        ...(sentAssessment?.classId ? { classId: sentAssessment.classId } : {}),
      },
      select: { matriculation: true },
    });
    const studentCode = enrolledStudent?.matriculation;
    assert.ok(studentCode, 'A avaliação enviada ao apoio deve ter um aluno matriculado para o teste.');
    const minimalPdf = Buffer.from(
      '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF',
    );
    const fd = new FormData();
    fd.append('file', new Blob([minimalPdf], { type: 'application/pdf' }), 'rn08.pdf');
    fd.append('studentCode', studentCode);

    const created = (await (
      await fetch(`${baseUrl}/assessments/${sent.id}/submissions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apoio.token}` },
        body: fd,
      })
    ).json()) as { id: string; answers: Array<{ id: string }> };

    try {
      const closeRes = await fetch(`${baseUrl}/submissions/${created.id}/review`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: created.answers.map(a => ({ id: a.id, awardedScore: 3 })),
        }),
      });
      assert.equal(closeRes.status, 200);
      assert.equal(((await closeRes.json()) as { status: string }).status, 'GRADED');

      const withoutReason = await fetch(`${baseUrl}/submissions/${created.id}/review`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: [{ id: created.answers[0].id, awardedScore: 5 }],
        }),
      });
      assert.equal(withoutReason.status, 400);

      const withReason = await fetch(`${baseUrl}/submissions/${created.id}/review`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${prof.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reason: 'Revisao de recurso deferida',
          answers: [{ id: created.answers[0].id, awardedScore: 5 }],
        }),
      });
      assert.equal(withReason.status, 200);
      const body = (await withReason.json()) as {
        totalScore: number;
        answers: Array<{ id: string; gradeChanges: Array<{ oldScore: number; newScore: number; reason: string }> }>;
      };
      assert.equal(body.totalScore, 8);
      const changed = body.answers.find(a => a.id === created.answers[0].id)!;
      assert.equal(changed.gradeChanges.length, 1);
      assert.equal(changed.gradeChanges[0].oldScore, 3);
      assert.equal(changed.gradeChanges[0].newScore, 5);
    } finally {
      await fetch(`${baseUrl}/submissions/${created.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${admin.token}` },
      });
    }
  });

  it('invalida o JWT no logout e apos troca de senha (SEG-02)', async () => {
    const session = await loginAs('TesteProfessor', 'TesteProf123');
    const meBefore = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(meBefore.status, 200);

    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const meAfterLogout = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    assert.equal(meAfterLogout.status, 401);

    const admin = await loginAs('Teste', 'TesteAdmin12');
    const users = (await (
      await fetch(`${baseUrl}/users`, { headers: { Authorization: `Bearer ${admin.token}` } })
    ).json()) as Array<{ id: string; email: string }>;
    const professor = users.find(user => user.email === 'testeprofessor@piaa.local');
    assert.ok(professor);

    const fresh = await loginAs('TesteProfessor', 'TesteProf123');
    const patchRes = await fetch(`${baseUrl}/users/${professor!.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${admin.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'TesteProf123' }),
    });
    assert.equal(patchRes.status, 200);

    const meAfterPasswordChange = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${fresh.token}` },
    });
    assert.equal(meAfterPasswordChange.status, 401);

    await prisma.user.update({
      where: { id: professor!.id },
      data: { mustChangePassword: false },
    });
  });

  it('exige troca de senha inicial e bloqueia demais rotas (SEG-04)', async () => {
    const email = `must-change-${Date.now()}@piaa.local`;
    const passwordHash = await (await import('bcryptjs')).default.hash('SenhaInicial12', 12);
    const created = await prisma.user.create({
      data: {
        name: 'Must Change',
        email,
        passwordHash,
        role: 'PROFESSOR',
        mustChangePassword: true,
      },
    });

    try {
      const loginRes = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'SenhaInicial12' }),
      });
      assert.equal(loginRes.status, 200);
      const session = (await loginRes.json()) as { token: string; user: { mustChangePassword: boolean } };
      assert.equal(session.user.mustChangePassword, true);

      const blocked = await fetch(`${baseUrl}/dashboard`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      assert.equal(blocked.status, 403);
      assert.equal(((await blocked.json()) as { code?: string }).code, 'MUST_CHANGE_PASSWORD');

      const weak = await fetch(`${baseUrl}/auth/change-password`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: 'SenhaInicial12', newPassword: 'Teste123' }),
      });
      assert.equal(weak.status, 400);

      const changed = await fetch(`${baseUrl}/auth/change-password`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: 'SenhaInicial12', newPassword: 'SenhaForte!2026' }),
      });
      assert.equal(changed.status, 200);
      const next = (await changed.json()) as { token: string; user: { mustChangePassword: boolean } };
      assert.equal(next.user.mustChangePassword, false);

      const oldToken = await fetch(`${baseUrl}/auth/me`, {
        headers: { Authorization: `Bearer ${session.token}` },
      });
      assert.equal(oldToken.status, 401);

      const allowed = await fetch(`${baseUrl}/dashboard`, {
        headers: { Authorization: `Bearer ${next.token}` },
      });
      assert.equal(allowed.status, 200);
    } finally {
      await prisma.user.delete({ where: { id: created.id } });
    }
  });

  it('bloqueia a conta apos 10 falhas de login consecutivas (SEG-03)', async () => {
    const email = `lockout-${Date.now()}@piaa.local`;
    const passwordHash = await (await import('bcryptjs')).default.hash('SenhaCorreta123', 12);
    const created = await prisma.user.create({
      data: {
        name: 'Lockout Test',
        email,
        passwordHash,
        role: 'PROFESSOR',
      },
    });

    try {
      for (let attempt = 0; attempt < 10; attempt += 1) {
        const fail = await fetch(`${baseUrl}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password: 'errada' }),
        });
        assert.equal(fail.status, 401);
        const body = (await fail.json()) as { message: string };
        assert.equal(body.message, 'Login ou senha inválidos.');
      }

      const locked = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'SenhaCorreta123' }),
      });
      assert.equal(locked.status, 401);
      assert.equal(((await locked.json()) as { message: string }).message, 'Login ou senha inválidos.');

      const row = await prisma.user.findUnique({
        where: { id: created.id },
        select: { failedLogins: true, lockedUntil: true },
      });
      assert.equal(row?.failedLogins, 10);
      assert.ok(row?.lockedUntil && row.lockedUntil > new Date());
    } finally {
      await prisma.user.delete({ where: { id: created.id } });
    }
  });
});

# PIAA — Plano de Melhorias e Guia de Implementação

Dec 6, 2026 · @Gabriel Cirqueira Barbosa

## Como usar este documento

Este plano lista todos os problemas encontrados no PIAA e, para cada um, diz **o que está errado, por que importa e como implementar a correção**. Ele foi escrito a partir da documentação do repositório (README, ARCHITECTURE, relatórios); alguns pontos precisam ser confirmados no código antes de mexer.

**Prioridades**

| Nível | Significado | Quando fazer |
| --- | --- | --- |
| P0 | Quebra a demo ou contradiz o pedido do professor | Antes da apresentação |
| P1 | Necessário antes de qualquer uso real (piloto com turma) | Próximas 2–4 semanas |
| P2 | Evolução para virar um produto completo | Depois do piloto |

**Esforço estimado:** P = pequeno (até 1 h) · M = médio (meio dia a 1 dia) · G = grande (vários dias).

**Fluxo de trabalho recomendado para o grupo**

1. Cada item deste documento vira uma *issue* no GitHub, com o código do item no título (ex.: `[RN-01] Permitir edição de avaliação`).
2. Uma branch por issue: `feat/rn-01-editar-avaliacao`, `fix/p0-03-async-errors`.
3. Commits curtos e no imperativo: `fix: impede crash em erro async do Express`.
4. Pull request pequeno, revisado por outra pessoa do grupo antes de entrar na `main`.
5. Ninguém faz push direto na `main` (ative *branch protection* no GitHub).

**Checklist de "pronto" para qualquer item**

- [ ] `npm run build` passa sem erro
- [ ] Testado manualmente com pelo menos 2 perfis (ex.: Professor e Apoio)
- [ ] Teste automatizado criado quando o item mexe em regra de negócio
- [ ] README/ARCHITECTURE atualizados se o comportamento mudou
- [ ] Migração Prisma criada com nome descritivo quando o schema mudou

## P0 — Antes da apresentação

São sete itens que cabem numa noite e evitam os riscos mais visíveis na demo: o sistema não subir numa máquina limpa, o servidor cair, ou o professor perceber que o fluxo pedido não funciona.

| Código | Item | Esforço | Responsável |
| --- | --- | --- | --- |
| P0-01 | Testar instalação do zero em outra máquina | M |  |
| P0-02 | Corrigir passo a passo do README | P |  |
| P0-03 | Impedir que erros async derrubem o servidor | P |  |
| P0-04 | Dar `SEND_TO_SUPPORT` ao Professor | P |  |
| P0-05 | Nota automática das objetivas (pré-preenchida) | M |  |
| P0-06 | Limpar contradições, senhas e caminhos locais da documentação | P |  |
| P0-07 | Roteiro de demo e divisão da fala | P |  |

### P0-01 — Testar instalação do zero

**Problema:** o projeto só foi rodado na máquina de quem o criou. Se não subir em outra máquina na hora da apresentação, a demo morre.

**Como fazer:**

1. Em outra máquina (de preferência a do Will, que desinstalou o Docker), instalar Docker Desktop e Node 22 ou superior.
2. `git clone` do repositório numa pasta nova.
3. Seguir o README **exatamente como está escrito**, sem pular nem improvisar.
4. Anotar cada passo que falhou ou ficou confuso. Esses pontos viram a correção do P0-02.
5. Rodar o `seed:demo` e percorrer o fluxo completo: login como Professor → criar avaliação → aprovar como Coordenador → baixar PDF como Apoio → enviar digitalização → corrigir como Professor.

### P0-02 — Corrigir o README

**Problema:** o passo 5 manda rodar `npm run prisma:migrate -- --name academic_workflow`. Num clone limpo, `prisma migrate dev` com `--name` **cria uma migração nova** em vez de só aplicar as existentes. O README também fala em "descompactar a pasta piaa", mas o projeto é um repositório Git.

**Como fazer:**

1. Criar no `server/package.json` o script `"prisma:deploy": "prisma migrate deploy"`.
2. Trocar o passo 5 por:

```bash
npm --workspace server run prisma:generate
npm --workspace server run prisma:deploy
npm --workspace server run seed
npm --workspace server run seed:demo
```

3. Trocar "Descompacte o projeto" por `git clone https://github.com/BrunoO-R/PBL---PIAA.git`.
4. Corrigir "limite de 15 MB" para "materiais até 15 MB, provas digitalizadas até 20 MB".
5. Adicionar um arquivo `.nvmrc` na raiz com a versão do Node usada (`22`) e o campo `"engines": { "node": ">=22" }` no `package.json` raiz.

### P0-03 — Impedir que erros async derrubem o servidor

**Problema:** no Express 4, se um handler `async` lança erro fora de um `try/catch` (ex.: o Prisma perde conexão), a Promise rejeitada não é capturada. No Node 15+ isso **encerra o processo**. Em uma demo, um erro bobo derruba tudo.

**Como fazer (solução rápida, 10 minutos):**

1. `npm --workspace server install express-async-errors`
2. Na **primeira linha** de `server/src/index.ts`, antes de importar o Express: `import 'express-async-errors';`
3. No fim do arquivo, depois de todas as rotas, adicionar um handler de erro central:

```ts
app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
  console.error('[erro]', req.method, req.path, err);
  if (err instanceof ZodError) {
    return res.status(400).json({ message: 'Dados inválidos', issues: err.issues });
  }
  res.status(500).json({ message: 'Erro interno. Tente novamente.' });
});
```

4. Testar: parar o container do Postgres com a API ligada, fazer uma requisição e confirmar que a API responde 500 **e continua no ar**.

A solução definitiva (migrar para Express 5) está no item AR-02.

### P0-04 — Professor envia para o Apoio

**Problema:** o pedido original diz "o professor vai revisar e mandar para o apoio". Por padrão, o perfil PROFESSOR não tem `SEND_TO_SUPPORT`, então o fluxo descrito não funciona sem o admin mexer nas permissões.

**Como fazer:**

1. Em `server/src/services/permissions.ts`, incluir `SEND_TO_SUPPORT` na lista padrão do PROFESSOR.
2. Como as permissões já estão gravadas no banco, atualizar também pela tela **Permissões** (ou criar um script que faça `upsert` em `RolePermission`).
3. Testar como Professor: aprovar uma avaliação e enviar ao Apoio.

### P0-05 — Nota automática das objetivas

**Problema:** o pedido diz "em vez de o professor corrigir, quem corrige é a plataforma". Hoje o professor digita a nota de **todas** as questões, inclusive as objetivas, mesmo quando a letra marcada já foi identificada. Corrigir objetiva é comparar letras: não precisa de IA.

**Como fazer:**

1. No back-end, depois de `segmentAnswersByQuestion` no upload (`POST /api/assessments/:id/submissions`), para cada questão `OBJECTIVE`:
   - detectar a letra marcada no texto da resposta (mover para o servidor a mesma lógica de `studentMarkedOption` do front);
   - gravar a letra em `Answer.selectedOptionLabel`;
   - se a letra bater com a alternativa `isCorrect`, gravar `suggestedScore = question.points`; se não bater, `suggestedScore = 0`; se não detectou, deixar `null`.
2. Manter `needsHumanReview = true`. O professor continua confirmando, mas com um clique.
3. No front, quando `suggestedScore` vier de uma objetiva, preencher o campo "Nota validada" com esse valor e mostrar o selo "Correção automática — confira".
4. Adicionar um botão "Confirmar todas as objetivas detectadas" que valida de uma vez as questões objetivas com letra identificada.
5. Na apresentação, mostrar isso como "a plataforma corrige as objetivas e o professor só confere".

### P0-06 — Limpar a documentação

Aplicar as correções da seção **Documentação** deste plano (DOC-01 a DOC-08). As mais urgentes: número de rotas (29 vs 35), frases dizendo que o OCR não separa por questão, links `file:///home/gabriel/...` e senhas no README.

### P0-07 — Roteiro de demo

**Problema:** o grupo teve pouco contato com o código e o Bruno pode não estar 100%. O professor vai perguntar como as coisas funcionam.

**Como fazer:**

1. Escrever um roteiro de 8 a 10 minutos com a ordem das telas (o mesmo fluxo do P0-01).
2. Dividir: cada pessoa apresenta uma parte e estuda o código daquela parte (ex.: uma pessoa fica com login e permissões, outra com avaliações e PDF, outra com OCR e correção).
3. Preparar respostas honestas para as perguntas prováveis:
   - "A IA gera a prova?" → Sim, integração pronta com OpenAI; fica desligada por padrão por privacidade (LGPD). Se possível, ligar com uma chave só para a demo, já que os dados são fictícios.
   - "Lê letra cursiva?" → O OCR local lê texto impresso bem; manuscrito é limitado. A proposta de evolução está na seção OCR (folha de respostas por áreas e reconhecimento de manuscrito).
   - "A nota é automática?" → Objetivas sim (P0-05); discursivas são sugeridas e sempre validadas pelo professor.
4. Ter o banco já populado e o sistema já rodando antes de começar. Não depender da internet da sala.

## Alinhamento com o pedido original

O pedido (transcrição do áudio no grupo) tem cinco pontos. O sistema atende bem dois, atende parcialmente dois e deixa um em aberto.

| Código | O que foi pedido | Situação atual | Prioridade |
| --- | --- | --- | --- |
| REQ-01 | Professor coloca conteúdos por curso, período e matéria | Atendido | — |
| REQ-02 | A plataforma gera a prova do semestre | Existe, mas vem desligado (IA) | P0/P1 |
| REQ-03 | Professor revisa e manda para o apoio | Professor não tem permissão de envio | P0 (ver P0-04) |
| REQ-04 | A plataforma corrige a prova | Professor digita todas as notas | P0 (ver P0-05) |
| REQ-05 | Transcrever discursivas com letra ruim | OCR local não lê manuscrito bem | P1/P2 |
| REQ-06 | Prova "do período e do curso" (integrada?) | Prova presa a uma só disciplina | Confirmar com o professor |

### REQ-02 — Geração de prova sem depender só da OpenAI

**Problema:** a geração é o recurso central do pedido, mas só funciona com `AI_PROVIDER=openai` e uma chave paga. Com a configuração padrão, o botão aparece desativado.

**Como fazer:**

1. **Curto prazo:** para a demo, configurar `AI_PROVIDER=openai`, `AI_MODEL` e `OPENAI_API_KEY` no `server/.env` com dados fictícios. Explicar que, em produção, depende de aprovação institucional.
2. **Médio prazo (P1):** criar uma interface de provedor no `assessment-generator.ts` para trocar de fornecedor sem mexer no resto:

```ts
interface AiProvider {
  generateQuestions(input: GenerationInput): Promise<GeneratedQuestion[]>;
  suggestGrades(input: GradingInput): Promise<GradeSuggestion[]>;
}
// implementações: OpenAiProvider, AnthropicProvider, OllamaProvider (local)
```

3. Uma implementação com **modelo local (Ollama)** permite gerar provas sem enviar material para fora, o que resolve o problema de privacidade.
4. **Sem IA (P1):** gerar a prova sorteando questões de um **banco de questões** da disciplina (ver FUT-01). Isso entrega "a plataforma gera a prova" de forma 100% determinística.

### REQ-05 — Discursivas manuscritas

O grupo deixou esse ponto "em aberto" no pedido. A proposta técnica completa está na seção **OCR e correção** (folha de respostas por áreas + reconhecimento de manuscrito). Para a apresentação, deixar claro que a versão atual valida o fluxo, e que a precisão em letra cursiva é a próxima etapa.

### REQ-06 — Prova por disciplina ou prova integrada?

**Problema:** o nome é "Plataforma **Integrada** de Avaliação" e o pedido fala em "prova do semestre de acordo com o período e o curso". Isso pode significar uma **prova interdisciplinar** do período (comum em faculdades), com questões de várias matérias. Hoje cada `Assessment` pertence a uma única `Subject`.

**Como fazer:**

1. **Primeiro, perguntar ao professor** qual é o formato. Não implementar antes da resposta.
2. Se for integrada, mudar o modelo:
   - `Assessment` passa a ter `periodId` e `courseId` (em vez de `subjectId`);
   - `Question` ganha `subjectId` (cada questão é de uma matéria);
   - cada professor monta as questões da sua matéria, e a coordenação junta tudo numa prova só;
   - o PDF agrupa as questões por disciplina.
3. Se for por disciplina, manter como está e registrar a decisão no ARCHITECTURE.md.

## Regras de negócio

O problema mais grave desta seção é o RN-01: uma avaliação não pode ser editada depois de criada, o que torna o fluxo de devolução inútil.

| Código | Problema | Prioridade | Esforço |
| --- | --- | --- | --- |
| RN-01 | Avaliação não pode ser editada | P1 | G |
| RN-02 | Avaliação nasce em revisão, sem rascunho | P1 | P |
| RN-03 | Transição rascunho → revisão exige permissão errada | P1 | P |
| RN-04 | Coordenador aprova sem ver o gabarito | P1 | M |
| RN-05 | Professor aprova a própria prova | P1 | P |
| RN-06 | Mesmo aluno pode ter duas digitalizações da mesma prova | P1 | P |
| RN-07 | Aluno identificado por texto livre | P1 | G |
| RN-08 | Nota alterada depois de fechada, sem histórico | P1 | M |
| RN-09 | Sem questão anulada e sem aluno ausente | P2 | M |
| RN-10 | Alternativas fixas em A–D | P2 | M |
| RN-11 | Notas em `Float` | P1 | P |
| RN-12 | Curso duplicado em Disciplina e Período | P2 | M |
| RN-13 | Excluir material apaga o rastro nas avaliações | P2 | M |
| RN-14 | Sem vínculo professor ↔ disciplina | P1 | M |
| RN-15 | Escopo de dados fixo por perfil, não por permissão | P2 | M |

### RN-01 — Permitir editar avaliação

**Problema:** não existe rota para alterar título, questões ou alternativas. Quando o coordenador "devolve para rascunho", o professor não tem como corrigir. A única saída é o admin excluir e alguém recriar.

**Como fazer:**

1. Criar `PUT /api/assessments/:id` com permissão `CREATE_ASSESSMENTS`, aceitando o mesmo corpo do `POST`.
2. Regras:
   - só edita se o status for `DRAFT` (ou `PENDING_REVIEW`, se o grupo preferir);
   - só o autor (ou ADMIN/COORDENADOR) edita;
   - bloquear (409) se já houver digitalizações.
3. Implementar em uma transação Prisma: apagar as questões antigas e criar as novas (`deleteMany` + `createMany`), ou fazer diff por `id` para preservar ids.
4. No front, reaproveitar o modal de criação em modo "editar", carregando os dados existentes.
5. Mostrar as `reviewNotes` do revisor no topo do modal, para o professor saber o que mudar.

### RN-02 e RN-03 — Rascunho e envio para revisão

**Problema:** `POST /api/assessments` cria direto em `PENDING_REVIEW`. E passar de `DRAFT` para `PENDING_REVIEW` exige `REVIEW_ASSESSMENTS`, quando quem envia para revisão é o próprio autor.

**Como fazer:**

1. No modal, dois botões: **Salvar rascunho** (`status: DRAFT`) e **Enviar para revisão** (`status: PENDING_REVIEW`).
2. Na máquina de estados, trocar a permissão da transição `DRAFT → PENDING_REVIEW` para `CREATE_ASSESSMENTS` + ser o autor.
3. Centralizar as transições num objeto só, fácil de testar:

```ts
const TRANSITIONS = {
  DRAFT:           { PENDING_REVIEW: 'CREATE_ASSESSMENTS' },
  PENDING_REVIEW:  { APPROVED: 'REVIEW_ASSESSMENTS', DRAFT: 'REVIEW_ASSESSMENTS' },
  APPROVED:        { SENT_TO_SUPPORT: 'SEND_TO_SUPPORT', PENDING_REVIEW: 'REVIEW_ASSESSMENTS' },
  SENT_TO_SUPPORT: { COMPLETED: 'SEND_TO_SUPPORT', APPROVED: 'REVIEW_ASSESSMENTS' },
  COMPLETED:       {},
} as const;
```

4. Ao devolver (`PENDING_REVIEW → DRAFT`), exigir `reviewNotes` preenchido.

### RN-04 — Gabarito controlado por permissão

**Problema:** o gabarito só é enviado para ADMIN e PROFESSOR, de forma fixa no código. O COORDENADOR tem permissão para aprovar provas e corrigir respostas, mas não vê o gabarito. Sem ele, não revisa a prova direito, e na correção o cartão verde/vermelho não funciona.

**Como fazer:**

1. Criar a permissão `VIEW_ANSWER_KEY` no enum `PermissionKey` (nova migração).
2. Padrão: ADMIN, PROFESSOR e COORDENADOR com acesso; APOIO sem.
3. Dependências: `REVIEW_ASSESSMENTS` e `REVIEW_ANSWERS` passam a exigir `VIEW_ANSWER_KEY`.
4. Trocar no back-end todo `if (role === 'ADMIN' || role === 'PROFESSOR')` por `hasPermission(user, 'VIEW_ANSWER_KEY')`.
5. Criar uma função única `sanitizeAssessment(assessment, user)` usada por todas as rotas que devolvem questões, para não esquecer nenhuma.

### RN-05 — Separar autor e revisor

**Problema:** o professor que criou a prova pode aprová-la. Não há controle de "quatro olhos".

**Como fazer:** na rota de status, ao aprovar (`→ APPROVED`), recusar com 403 se `assessment.professorId === user.id`, exceto ADMIN. Deixar essa regra configurável em `SystemSetting` (`requireIndependentReview: boolean`), porque em turmas pequenas pode não haver outro revisor.

### RN-06 — Uma digitalização por aluno e por prova

**Como fazer:**

1. No `schema.prisma`, em `Submission`: `@@unique([assessmentId, studentCode])`.
2. Antes da migração, verificar se há duplicatas no banco e limpá-las.
3. Na rota de upload, capturar o erro `P2002` do Prisma e responder 409: "Já existe uma prova deste aluno. Remova a anterior ou substitua."
4. Oferecer a ação **Substituir digitalização** no front.

### RN-07 — Cadastro de alunos e turmas

**Problema:** `studentCode` é texto digitado na hora. Um erro de digitação cria uma nota que não pertence a ninguém, e o portal do aluno nunca consegue mostrar as notas dele.

**Como fazer:**

1. Novos modelos:

```prisma
model Student {
  id           String  @id @default(cuid())
  registration String  @unique   // matrícula
  name         String
  userId       String? @unique   // liga ao login do perfil STUDENT
  enrollments  Enrollment[]
  submissions  Submission[]
}

model ClassGroup {               // turma
  id        String @id @default(cuid())
  subjectId String
  semester  String
  year      Int
  enrollments Enrollment[]
}

model Enrollment {
  studentId    String
  classGroupId String
  @@id([studentId, classGroupId])
}
```

2. `Submission` passa a ter `studentId` (manter `studentCode` durante a migração e depois remover).
3. Tela de importação de alunos por CSV (`matricula;nome;email`), porque ninguém vai cadastrar 300 alunos à mão.
4. No upload, o campo de matrícula vira um autocomplete que só aceita alunos da turma.
5. Com isso, o portal do aluno pode listar as próprias notas (quando a nota estiver `GRADED` e publicada).

### RN-08 — Histórico de notas

**Problema:** depois de `GRADED`, a nota pode ser trocada sem deixar rastro. Em caso de reclamação de aluno, não há como provar quem mudou o quê.

**Como fazer:**

1. Criar o modelo `GradeChange` (`answerId`, `oldScore`, `newScore`, `changedById`, `reason`, `createdAt`).
2. No `PATCH /api/submissions/:id/review`, se a submissão já estiver `GRADED`, exigir o campo `reason` e gravar um `GradeChange` para cada nota alterada.
3. Mostrar o histórico na tela de correção (ícone de relógio ao lado da nota).

### RN-09 — Questão anulada e aluno ausente

**Como fazer:**

1. `Question.annulled Boolean @default(false)`. Quando anulada, todos os alunos recebem a pontuação integral nela, recalculando `totalScore` de todas as submissões da prova.
2. Para ausentes, permitir criar uma `Submission` sem arquivo com status `ABSENT` (novo valor no enum), nota 0 e sem OCR.

### RN-10 — Alternativas configuráveis

**Como fazer:** remover a fixação de 4 alternativas no Zod, no formulário e no PDF. Aceitar de 2 a 5 alternativas (A–E) por questão. Ajustar o parser de importação (`/^([A-E])\s*[).:\-]/`) e o schema JSON da IA.

### RN-11 — Notas em Decimal

**Problema:** `points`, `awardedScore` e `totalScore` são `Float`. Somar `0.1 + 0.2` em ponto flutuante dá `0.30000000000000004`, o que gera notas como 6,999999.

**Como fazer:** trocar para `Decimal @db.Decimal(5,2)` no schema, criar a migração e usar `Prisma.Decimal` nas somas. No JSON, devolver como número com 2 casas.

### RN-12 — Normalizar curso, período e disciplina

**Problema:** `Subject` tem `courseId` e `periodId`, e o `Period` já tem `courseId`. Nada impede uma disciplina apontar para o Curso A e um período do Curso B.

**Como fazer:** remover `Subject.courseId` e obter o curso via `subject.period.course`. Se for mais simples manter, validar no `POST /api/subjects` que `period.courseId === courseId`.

### RN-13 — Exclusão lógica (soft delete)

**Como fazer:** adicionar `deletedAt DateTime?` em `Content` (e depois em `Assessment` e `Submission`). Excluir passa a preencher `deletedAt`; as listagens filtram `deletedAt: null`. O arquivo físico só é apagado por uma rotina de retenção (ver SEG-10). Assim, uma avaliação continua sabendo de quais materiais veio.

### RN-14 — Professor ligado às suas disciplinas

**Problema:** qualquer professor cria provas e materiais para qualquer disciplina.

**Como fazer:**

1. Modelo `TeachingAssignment` (`professorId`, `subjectId`, `semester`, `year`).
2. Tela para o admin/coordenador atribuir disciplinas a professores.
3. Nas rotas de materiais e avaliações, o PROFESSOR só vê e cria nas disciplinas atribuídas a ele.
4. O seletor de disciplina no front mostra só as dele.

### RN-15 — Escopo por permissão

**Problema:** a regra "professor só vê os próprios materiais" está fixa no código pelo papel. Isso contradiz a matriz configurável.

**Como fazer:** criar permissões de escopo (`VIEW_ALL_MATERIALS`, `VIEW_ALL_SUBMISSIONS`). Quem não tem, vê só o próprio, ou o das suas disciplinas, depois do RN-14.

## OCR e correção

A mudança que mais melhora a correção é o OCR-01: gerar a prova já com áreas de resposta em posições fixas. Assim o sistema sabe onde está cada resposta sem depender do aluno escrever "Resposta 1:". Os itens OCR-02, OCR-03 e OCR-04 dependem dele.

| Código | Melhoria | Prioridade | Esforço |
| --- | --- | --- | --- |
| OCR-01 | Folha de respostas com áreas fixas | P1 | G |
| OCR-02 | Cartão-resposta com bolinhas (OMR) | P1 | G |
| OCR-03 | QR code por aluno e por prova | P1 | M |
| OCR-04 | Upload em lote da turma inteira | P1 | M |
| OCR-05 | Reconhecimento de manuscrito (HTR) | P2 | G |
| OCR-06 | OCR em fila, fora da requisição | P1 | M |
| OCR-07 | Detecção de alternativa só no servidor | P1 | P |
| OCR-08 | Mascarar cabeçalho antes de enviar à IA | P1 | M |

### OCR-01 — Folha de respostas com áreas fixas

**Problema:** a separação por questão procura marcadores como "Resposta 1:" ou "Questão 1:" no texto do OCR. Em prova real, o aluno não escreve isso: ele responde no espaço embaixo da pergunta. Sem marcador, todo o texto cai na transcrição geral e o professor separa à mão.

**Ideia:** como o próprio sistema gera o PDF da prova, ele sabe **exatamente** onde ficou cada caixa de resposta. Basta guardar essas coordenadas e, na digitalização, recortar cada caixa e fazer OCR só nela ("OCR por zona").

**Como fazer:**

1. **Na geração do PDF (PDFKit):**
   - desenhar 4 marcadores pretos (quadrados de \~8 mm) nos cantos de cada página, para alinhar a imagem depois;
   - para cada questão discursiva, desenhar um retângulo de resposta com borda;
   - guardar as coordenadas de cada retângulo (página, x, y, largura, altura em pontos PDF).
2. **Novo modelo** para guardar o layout:

```prisma
model AnswerRegion {
  id           String @id @default(cuid())
  assessmentId String
  questionId   String
  page         Int
  x            Float  // em pontos PDF
  y            Float
  width        Float
  height       Float
}
```

3. **Congelar o layout:** a prova enviada ao Apoio não pode mudar depois. Gerar o PDF uma vez no `SENT_TO_SUPPORT`, salvar em disco e servir sempre o mesmo arquivo (hoje o PDF é gerado sob demanda a cada download).
4. **Na digitalização:**
   - converter cada página do PDF em imagem (ex.: `pdftoppm` do Poppler, ou `pdf-to-img` no Node) em 300 DPI;
   - localizar os 4 marcadores e corrigir rotação e perspectiva (OpenCV: `findContours` + `getPerspectiveTransform` + `warpPerspective`);
   - converter as coordenadas de cada `AnswerRegion` de pontos PDF para pixels (`pixels = pontos × 300 / 72`);
   - recortar cada região e rodar o OCR só nela;
   - gravar o texto direto em `Answer.transcribedText` da questão certa.
5. **Onde rodar o OpenCV:** a forma mais simples é um pequeno serviço em Python (FastAPI + OpenCV + Tesseract) chamado pelo Node. A alternativa é `opencv4nodejs` ou `@techstark/opencv-js` direto no Node, que é mais trabalhoso de instalar.
6. Manter a separação atual por marcadores como **plano B**, quando os marcadores não forem encontrados (ex.: prova impressa por outro sistema).

### OCR-02 — Cartão-resposta com bolinhas (OMR)

**Problema:** a detecção de objetivas procura textos como "Alternativa B" ou "B)" na transcrição. No papel, o aluno faz um X ou circula a letra, e o Tesseract não lê marcação: ele lê letras impressas. Isso só funciona na demo porque o PDF de teste é digitado.

**Como fazer:**

1. No PDF, adicionar uma página (ou bloco) de **cartão-resposta**: uma linha por questão objetiva, com círculos A, B, C, D (E), igual ao ENEM.
2. Guardar a posição de cada círculo (mesmo modelo do OCR-01, com um campo `optionLabel`).
3. Na digitalização, depois de alinhar a página pelos marcadores:
   - recortar cada círculo;
   - binarizar (preto e branco) e contar a proporção de pixels pretos;
   - círculo com mais de \~40% preto = marcado (calibrar com provas reais).
4. Regras de negócio:
   - nenhum marcado → `selectedOptionLabel = null`, nota 0, aviso "em branco";
   - dois ou mais marcados → anulada para o aluno, aviso "rasura" para o professor conferir;
   - um marcado → compara com o gabarito e preenche a nota (liga com o P0-05).
5. Isso não precisa de OCR nem de IA. É a parte mais confiável de todo o sistema e entrega o "a plataforma corrige" para as objetivas.

### OCR-03 — QR code por aluno e por prova

**Problema:** hoje o Apoio envia uma prova por vez e digita a matrícula. Com 40 alunos por turma e várias turmas, isso é lento e gera erro de digitação.

**Como fazer:**

1. Depois do RN-07 (cadastro de alunos), gerar **uma prova personalizada por aluno** da turma: mesmo conteúdo, mas com nome, matrícula e um QR code no cabeçalho de cada página.
2. Conteúdo do QR: `PIAA|<assessmentId>|<studentId>|<página>`. Se quiser evitar falsificação, acrescentar um HMAC curto assinado com uma chave do servidor.
3. Gerar com a biblioteca `qrcode` (Node) e inserir no PDFKit como imagem.
4. Oferecer o download de um único PDF com as provas da turma inteira, já em ordem alfabética, pronto para imprimir.
5. Na digitalização, ler o QR de cada página (`jsQR` no Node, ou `pyzbar`/OpenCV no serviço Python) para saber automaticamente de qual aluno e de qual página é.

### OCR-04 — Upload em lote

**Como fazer:**

1. Nova rota `POST /api/assessments/:id/submissions/batch` que aceita um PDF grande (o scanner gera um arquivo só com a turma inteira).
2. O servidor separa o PDF em páginas, lê o QR de cada uma e agrupa as páginas por aluno.
3. Cria uma `Submission` por aluno e coloca cada uma na fila de processamento (OCR-06).
4. Tela de resultado do lote: "38 provas identificadas, 2 páginas sem QR legível". As páginas sem QR vão para uma lista onde o Apoio escolhe o aluno manualmente.

### OCR-05 — Reconhecimento de manuscrito (HTR)

**Problema:** o Tesseract foi feito para texto impresso. Em letra cursiva, especialmente letra ruim (o problema citado no pedido), a taxa de erro é alta.

**Opções, da mais privada para a mais precisa:**

| Opção | Onde roda | Precisão em manuscrito | Privacidade | Custo |
| --- | --- | --- | --- | --- |
| Tesseract (atual) | Local | Baixa | Total | Grátis |
| TrOCR (modelo da Microsoft, Hugging Face) | Local, com GPU de preferência | Média | Total | Grátis (hardware) |
| Google Document AI / Azure Document Intelligence | Nuvem | Alta | Exige contrato e aprovação (LGPD) | Por página |
| Modelo multimodal (Claude, GPT, Gemini) lendo o recorte | Nuvem | Alta | Exige contrato e aprovação (LGPD) | Por chamada |

**Como fazer:**

1. Criar uma interface `HandwritingRecognizer` com o método `recognize(image: Buffer): Promise<{ text: string; confidence: number }>`.
2. Implementar primeiro com Tesseract (o que já existe) e depois com a opção escolhida pela instituição.
3. Enviar **só o recorte da caixa de resposta** (OCR-01), nunca a página inteira. Isso reduz custo e evita enviar nome e matrícula.
4. Gravar a `confidence` por resposta e destacar em amarelo, para o professor, as respostas com confiança baixa.
5. Mostrar sempre a imagem recortada ao lado da transcrição, para o professor comparar sem abrir o PDF inteiro.

### OCR-06 — Processamento em fila

**Problema:** o OCR roda dentro da requisição de upload. Um PDF de 20 MB pode levar minutos; a requisição pode estourar o tempo limite, e vários uploads ao mesmo tempo sobrecarregam o servidor. Os status `UPLOADED` e `READY_FOR_GRADING` já existem no enum e não são usados.

**Como fazer:**

1. Instalar `pg-boss` (fila que usa o próprio PostgreSQL, sem precisar de Redis).
2. O upload só salva o arquivo, cria a `Submission` com status `UPLOADED` e coloca um job `process-submission` na fila. Responde 202 na hora.
3. Um worker (processo separado: `npm run worker`) pega o job, muda para `PROCESSING`, roda OCR e separação, e termina em `READY_FOR_GRADING` (ou `NEEDS_REVIEW` se falhar).
4. Limitar a concorrência do worker (ex.: 2 provas ao mesmo tempo) e configurar 3 tentativas em caso de erro.
5. No front, mostrar o status com atualização a cada 5 segundos (ou via Server-Sent Events) enquanto estiver processando.

### OCR-07 — Uma só fonte de verdade para a alternativa marcada

**Problema:** o campo `Answer.selectedOptionLabel` existe no banco, mas o front recalcula a letra com regex (`studentMarkedOption`) a cada digitação. Servidor e tela podem discordar.

**Como fazer:** mover a detecção para um serviço do back-end (`option-detection.ts`), gravar em `selectedOptionLabel` no processamento e no salvamento da revisão, e fazer o front só exibir o valor que vem da API. Se o professor alterar a letra manualmente, salvar a letra escolhida por ele.

### OCR-08 — Proteger dados pessoais antes da IA

**Problema:** a documentação diz que a sugestão de correção não envia nome nem matrícula. Mas o aluno escreve o próprio nome no topo da folha, e se a separação falhar, esse texto entra na resposta da questão 1 e vai para a OpenAI.

**Como fazer:**

1. Com o OCR-01, enviar apenas o texto das caixas de resposta, nunca o cabeçalho.
2. Antes de enviar, substituir no texto o nome e a matrícula do aluno (que o sistema conhece) por `[ALUNO]`, e aplicar regex para CPF, e-mail e telefone.
3. Gravar em log o que foi enviado (sem o conteúdo), com data e quem pediu, para auditoria.

## Segurança e LGPD

O sistema guarda notas, nomes, matrículas e caligrafia de alunos, que são dados pessoais protegidos pela LGPD. Nada desta seção é urgente para a demo (exceto o P0-03), mas tudo é obrigatório antes de uso com alunos reais.

| Código | Problema | Prioridade | Esforço |
| --- | --- | --- | --- |
| SEG-01 | Token JWT no `localStorage` | P1 | M |
| SEG-02 | Logout não invalida o token | P1 | M |
| SEG-03 | Sem proteção contra força bruta no login | P1 | P |
| SEG-04 | Senha padrão fraca e senhas no README | P0/P1 | P |
| SEG-05 | Troca de perfil (impersonation) sem auditoria | P1 | P |
| SEG-06 | Upload validado só por mimetype | P1 | M |
| SEG-07 | Banco e Vite expostos na rede | P1 | P |
| SEG-08 | Dependências vulneráveis | P1 | M |
| SEG-09 | Sem trilha de auditoria | P1 | M |
| SEG-10 | Sem política de retenção e direitos do titular | P1 | M |
| SEG-11 | Fontes carregadas do Google | P2 | P |
| SEG-12 | Validar variáveis de ambiente na inicialização | P1 | P |

### SEG-01 — Token em cookie HttpOnly

**Problema:** o JWT fica em `localStorage`. Qualquer script malicioso que rode na página (XSS) consegue ler e roubar o token.

**Como fazer:**

1. No login, em vez de devolver o token no JSON, enviar como cookie:

```ts
res.cookie('piaa_session', token, {
  httpOnly: true,                 // JavaScript não lê
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge: 8 * 60 * 60 * 1000,
  path: '/api',
});
```

2. Instalar `cookie-parser` e, no middleware `auth`, ler o token de `req.cookies.piaa_session`.
3. No front, trocar o header `Authorization` por `fetch(url, { credentials: 'include' })`.
4. Como o cookie vai automaticamente, proteger contra CSRF: exigir um header customizado (ex.: `X-Requested-With: piaa`) em toda requisição que altera dados (`POST`, `PUT`, `PATCH`, `DELETE`). Navegadores não deixam outro site mandar esse header sem CORS.
5. Para a troca de perfil, usar um segundo cookie (`piaa_impersonation`) em vez de guardar a sessão do admin no `sessionStorage`.

### SEG-02 — Logout de verdade

**Como fazer:**

1. Adicionar `User.tokenVersion Int @default(0)` e colocar a versão dentro do JWT.
2. O middleware `auth` (que já consulta o usuário no banco) recusa o token se `payload.tokenVersion !== user.tokenVersion`.
3. `POST /api/auth/logout` incrementa `tokenVersion` e apaga o cookie.
4. O mesmo mecanismo serve para "sair de todos os dispositivos" e para invalidar tudo quando a senha muda.

### SEG-03 — Limitar tentativas de login

**Como fazer:**

1. Criar um rate limit separado só para `/api/auth/login`: 5 tentativas por 15 minutos, por IP **e** por e-mail.
2. Após 10 falhas seguidas na mesma conta, bloquear por 15 minutos (`User.failedLogins`, `User.lockedUntil`).
3. Responder sempre a mesma mensagem ("Usuário ou senha inválidos") para não revelar se o e-mail existe.
4. Se o sistema ficar atrás de Nginx, configurar `app.set('trust proxy', 1)`, senão o rate limit enxerga todos os usuários com o mesmo IP.

### SEG-04 — Senhas padrão

**Como fazer:**

1. Tirar do README as senhas de demo. Colocá-las só no `seed-demo.ts` e no `.env.example`.
2. Adicionar `User.mustChangePassword Boolean @default(false)`; o seed cria o admin com `true`.
3. Enquanto `mustChangePassword` for `true`, a API só aceita `GET /api/auth/me` e `POST /api/auth/change-password`; o front mostra uma tela de troca obrigatória.
4. Política de senha: mínimo 10 caracteres e recusar as 10.000 senhas mais comuns (lista em arquivo).
5. Em produção, o seed demo não deve rodar (checar `NODE_ENV`).

### SEG-05 — Auditoria da troca de perfil

**Problema:** a troca de perfil só é bloqueada se `NODE_ENV=production`. Em servidor de faculdade é comum esquecer essa variável, e o recurso fica ligado.

**Como fazer:**

1. Inverter a lógica: o recurso só funciona se `NODE_ENV === 'development'` **e** a flag estiver ligada.
2. Registrar cada troca na auditoria (SEG-09): quem, para qual conta, quando.
3. Toda ação feita durante a troca grava `impersonatedBy` junto, para saber que não foi o próprio usuário.
4. Bloquear ações destrutivas (excluir, fechar nota) durante a troca.

### SEG-06 — Upload seguro

**Como fazer:**

1. Atualizar para `multer@2` (correções de segurança).
2. Validar a assinatura real do arquivo com `file-type`: PDF começa com `%PDF`, DOCX/PPTX são ZIP (`PK`). Recusar se não bater com a extensão.
3. Gerar nome aleatório no disco (`crypto.randomUUID()`) e nunca usar o nome enviado pelo usuário no caminho.
4. Se a validação Zod falhar depois do upload, apagar `req.file.path` no `catch` (hoje o arquivo fica órfão em `uploads/`).
5. Limitar DOCX/PPTX a um tamanho descompactado máximo (proteção contra zip bomb).
6. Em produção, passar os arquivos por antivírus (ClamAV em container, chamado via `clamscan`) antes de processar.
7. Servir os arquivos com `Content-Disposition: attachment` quando não for PDF, e com `X-Content-Type-Options: nosniff` (o Helmet já envia este).

### SEG-07 — Fechar portas

**Como fazer:**

1. No `docker-compose.yml`: `ports: ["127.0.0.1:5432:5432"]` (só a máquina local acessa).
2. Trocar `piaa_dev_password` por uma senha gerada e lida do `.env`.
3. No `client/package.json`, tirar `--host 0.0.0.0` do script `dev` (deixar um script `dev:lan` separado, para quando quiser testar no celular).
4. Em produção: Nginx ou Caddy na frente com HTTPS (Caddy gera o certificado sozinho), e a API ouvindo só em `127.0.0.1`.

### SEG-08 — Dependências

**Como fazer:**

1. Rodar `npm audit` com internet e anotar o que realmente aparece. O relatório atual cita `zod` e `prisma`, mas isso precisa ser confirmado.
2. Atualizar um pacote major por vez, em branch própria, rodando os testes (AR-04) a cada passo.
3. Ativar o **Dependabot** no GitHub (`.github/dependabot.yml`) para receber PRs automáticos de atualização.

### SEG-09 — Trilha de auditoria

**Como fazer:**

1. Modelo `AuditLog` (`id`, `actorId`, `impersonatedBy?`, `action`, `entity`, `entityId`, `before Json?`, `after Json?`, `ip`, `createdAt`).
2. Função `audit(req, action, entity, id, before, after)` chamada nas ações sensíveis: login, troca de perfil, mudança de permissão, aprovação de prova, fechamento e alteração de nota, exclusões, download de provas e uso da IA.
3. Tela de consulta só para ADMIN, com filtros por usuário, ação e data.
4. A tabela só recebe inserções: a aplicação não tem rota para editar nem apagar registros de auditoria.

### SEG-10 — LGPD: retenção e direitos do titular

**Como fazer:**

1. Definir com a instituição por quanto tempo guardar as provas digitalizadas (ex.: 2 semestres após a nota final) e registrar em `SystemSetting.scanRetentionDays`.
2. Criar uma rotina diária (job no `pg-boss`) que apaga os PDFs vencidos e mantém só a nota e a transcrição (ou apaga tudo, conforme a política).
3. Exportação dos dados de um aluno (JSON/PDF) para atender pedidos de acesso.
4. Uma página de **aviso de privacidade** no login explicando quais dados são tratados e para quê.
5. Documentar no README quem é o controlador (a instituição) e o encarregado (DPO).
6. Antes de ligar qualquer IA externa: contrato com o fornecedor, avaliação de impacto (RIPD) e aprovação formal.

### SEG-11 — Fontes locais

**Como fazer:** `npm install @fontsource/dm-sans @fontsource/manrope`, importar no `main.tsx` e remover o `<link>` do Google Fonts. O sistema passa a funcionar sem internet e não envia o IP dos usuários ao Google.

### SEG-12 — Configuração validada

**Como fazer:** criar `server/src/config.ts` que lê `process.env` com um schema Zod e **para o servidor na inicialização** se algo estiver faltando ou inválido (ex.: `JWT_SECRET` com menos de 32 caracteres em produção, `AI_PROVIDER=openai` sem `OPENAI_API_KEY`). O resto do código importa `config` em vez de ler `process.env` direto.

## Arquitetura, testes e infraestrutura

Hoje dois arquivos concentram quase tudo: `server/src/index.ts` (35 rotas) e `client/src/App.tsx` (estado e telas). Isso funciona para um MVP, mas faz cada mudança mexer no mesmo arquivo e gera conflito de merge quando quatro pessoas trabalham juntas. Por isso o AR-01 e o AR-04 vêm antes dos outros itens P1.

| Código | Melhoria | Prioridade | Esforço |
| --- | --- | --- | --- |
| AR-01 | Dividir o back-end em módulos | P1 | G |
| AR-02 | Migrar para Express 5 | P1 | M |
| AR-03 | Dividir o front-end com React Router e TanStack Query | P1 | G |
| AR-04 | Testes automatizados | P1 | G |
| AR-05 | CI no GitHub Actions + lint e formatação | P1 | P |
| AR-06 | Paginação nas listagens | P1 | M |
| AR-07 | Logs estruturados | P1 | P |
| AR-08 | Docker da aplicação completa | P2 | M |
| AR-09 | Arquivos em storage de objetos e backup | P2 | M |
| AR-10 | Contrato de API compartilhado | P2 | M |

### AR-01 — Estrutura do back-end

**Estrutura sugerida (por módulo de negócio):**

```text
server/src/
  app.ts                 # cria o Express, middlewares globais
  server.ts              # sobe o servidor (app.listen)
  config.ts              # variáveis de ambiente validadas (SEG-12)
  lib/
    prisma.ts            # instância única do PrismaClient
    errors.ts            # classes HttpError, NotFound, Forbidden...
    audit.ts
  middlewares/
    auth.ts              # valida token, carrega usuário
    require-permission.ts
    validate.ts          # validate(schemaZod) para body/params/query
    error-handler.ts
  modules/
    auth/        auth.routes.ts  auth.service.ts  auth.schemas.ts
    users/       ...
    courses/     ...
    contents/    ...
    assessments/ assessments.routes.ts  assessments.service.ts
                 assessments.schemas.ts  status-machine.ts  pdf.ts
    submissions/ ...
    admin/       ...
  services/              # já existentes: documents, ocr, ai...
  jobs/                  # workers da fila (OCR-06)
```

**Regras de divisão:**

- **routes**: só define URL, middlewares de permissão e validação, e chama o service.
- **service**: regra de negócio e acesso ao banco. Não conhece `req` nem `res`. É o que se testa.
- **schemas**: os schemas Zod de entrada e saída.
- Erros de negócio são lançados como `throw new HttpError(409, 'mensagem')` e o `error-handler` transforma em resposta.

**Como migrar sem quebrar nada:** mover **um módulo por PR**, começando pelo mais simples (`courses`), e testar após cada um. Não reescrever regra de negócio junto com a mudança de lugar.

### AR-02 — Express 5

**Como fazer:** `npm install express@5 @types/express@5`. O Express 5 captura erros de handlers `async` sozinho, então o `express-async-errors` (P0-03) pode ser removido. Pontos de atenção na migração: a sintaxe de rotas com curinga mudou (`*` passa a ter nome, ex.: `/*splat`), e `req.query` virou somente leitura. Depois da troca, rodar todos os testes.

### AR-03 — Estrutura do front-end

**Problema:** sem roteador, não existem URLs para as telas. O botão voltar do navegador não funciona, o F5 volta para o início e não dá para mandar o link de uma prova para alguém.

**Como fazer:**

1. `npm install react-router-dom @tanstack/react-query`.
2. Rotas sugeridas:

```text
/login
/                         (dashboard)
/avaliacoes               /avaliacoes/nova    /avaliacoes/:id    /avaliacoes/:id/editar
/materiais                /materiais/:id
/digitalizacoes           /digitalizacoes/:id (tela de correção)
/admin/usuarios           /admin/permissoes   /admin/configuracoes
/aluno                    (portal do aluno)
```

3. Um componente `<RequirePermission perm="VIEW_ASSESSMENTS">` envolvendo cada rota protegida.
4. Trocar os `useState` + `useEffect` de busca de dados por `useQuery` (cache, loading e erro automáticos) e as ações por `useMutation` com `invalidateQueries`.
5. Estrutura de pastas:

```text
client/src/
  api/          # um arquivo por recurso: assessments.ts, submissions.ts...
  components/   # botões, modais, tabelas reutilizáveis
  features/     # assessments/, contents/, submissions/, admin/
  hooks/        # useAuth, usePermission
  routes.tsx
```

6. Migrar uma tela por PR, começando pela mais simples (Configurações).

### AR-04 — Testes

**Problema:** o projeto não tem nenhum teste. Todas as verificações dos relatórios foram manuais, e qualquer refatoração (AR-01, AR-03) fica arriscada.

**Como fazer, em ordem de valor:**

1. **Testes unitários (Vitest)** das funções puras, que são as mais fáceis de testar e as que mais escondem bugs:
   - `parseAssessmentText` (importação de provas): uma prova de exemplo por formato;
   - `segmentAnswersByQuestion`;
   - detecção de alternativa marcada;
   - máquina de estados (todas as transições válidas e inválidas);
   - cálculo de `totalScore`;
   - validação de dependências de permissões.
2. **Testes de API (Vitest + Supertest)** com um banco Postgres de teste (container separado, `DATABASE_URL` própria, `prisma migrate reset --force` antes de rodar):
   - para cada rota: sem token → 401; sem permissão → 403; com permissão → sucesso;
   - Apoio nunca recebe `answerKey`, `rubric` ou `isCorrect`;
   - professor não vê material de outro professor;
   - nota só fecha quando todas as respostas foram validadas.
3. **Teste ponta a ponta (Playwright)**: o fluxo completo do P0-01, rodando no navegador. Um teste só já pega a maioria das regressões graves.
4. Meta inicial: cobrir 100% das regras listadas acima, sem se preocupar com porcentagem geral de cobertura.

### AR-05 — CI e padrão de código

**Como fazer:**

1. ESLint (`typescript-eslint`, `eslint-plugin-react-hooks`) e Prettier na raiz, com scripts `npm run lint` e `npm run format`.
2. `husky` + `lint-staged` para formatar automaticamente antes de cada commit.
3. Arquivo `.github/workflows/ci.yml` que, em todo PR, sobe um Postgres de serviço e roda `npm ci`, `lint`, `build`, `prisma migrate deploy` e `test`.
4. Na proteção da `main`, exigir que o CI passe antes do merge.

### AR-06 — Paginação

**Problema:** `GET /api/submissions` devolve todas as digitalizações com todas as respostas. Com algumas turmas, isso vira megabytes por requisição.

**Como fazer:** aceitar `?page=1&pageSize=20` (ou cursor) e filtros (`assessmentId`, `status`, `semester`) em todas as listagens. A listagem devolve só o resumo; as respostas completas vêm em `GET /api/submissions/:id`. Criar índices no banco para os filtros mais usados (`@@index([assessmentId, status])`).

### AR-07 — Logs

**Como fazer:** usar `pino` + `pino-http`. Cada requisição ganha um `requestId`, que aparece em todos os logs dela e volta no header `X-Request-Id`. Em desenvolvimento, `pino-pretty` para ficar legível. Nunca logar senha, token ou o conteúdo das respostas dos alunos.

### AR-08 — Docker completo

**Como fazer:** criar `server/Dockerfile` e `client/Dockerfile` (multi-stage: build e depois imagem enxuta), e um `docker-compose.prod.yml` com `postgres`, `api`, `worker`, `web` (Nginx servindo o build do React e fazendo proxy de `/api`) e, opcionalmente, `clamav`. Assim, um único `docker compose up` sobe tudo, e ninguém precisa instalar Node na máquina.

### AR-09 — Arquivos e backup

**Como fazer:**

1. Criar uma interface `FileStorage` (`save`, `read`, `delete`) com duas implementações: `LocalStorage` (atual) e `S3Storage` (MinIO local ou S3 compatível). A escolha é feita por variável de ambiente.
2. Backup diário do Postgres (`pg_dump`) e dos arquivos, guardado fora do servidor, com teste de restauração pelo menos uma vez.

### AR-10 — Tipos compartilhados

**Problema:** os tipos das respostas da API são escritos duas vezes (servidor e cliente) e podem divergir.

**Como fazer:** criar um workspace `shared/` com os schemas Zod de entrada e saída. O servidor usa para validar e o cliente usa `z.infer<>` para tipar. Alternativa mais completa: gerar a documentação OpenAPI a partir dos schemas (`zod-to-openapi`) e expor em `/api/docs`.

## Experiência de uso (UX)

O ganho maior está na tela de correção (UX-03): é onde o professor passa mais tempo, e hoje ele corrige uma prova de cada vez.

| Código | Melhoria | Prioridade | Esforço |
| --- | --- | --- | --- |
| UX-01 | Status sem depender só de cor | P1 | P |
| UX-02 | Dashboard pessoal | P1 | M |
| UX-03 | Correção por turma | P1 | G |
| UX-04 | Telas de cursos, períodos e disciplinas | P1 | M |
| UX-05 | Portal do aluno com notas | P2 | M |
| UX-06 | Estados de carregamento, erro e vazio | P1 | M |
| UX-07 | Acessibilidade geral | P2 | M |
| UX-08 | Confirmações e desfazer | P2 | P |

### UX-01 — Status acessível

**Problema:** o cartão da alternativa marcada usa só verde, vermelho e amarelo. Cerca de 8% dos homens têm algum tipo de daltonismo, e vermelho/verde é o par mais confundido.

**Como fazer:** acrescentar ícone e texto em todo status com cor: ✓ "Correta", ✗ "Incorreta", ? "Não identificada". Usar os ícones `Check`, `X` e `HelpCircle` do `lucide-react`, que o projeto já usa.

### UX-02 — Dashboard por perfil

**Problema:** o dashboard mostra totais do sistema inteiro. Para o professor, o que importa é o que ele precisa fazer agora.

**Como fazer:** `GET /api/dashboard` devolve blocos diferentes conforme as permissões do usuário:

- **Professor:** minhas provas devolvidas para ajuste, provas aguardando minha correção, provas com correção pendente por turma.
- **Coordenador:** provas aguardando aprovação, prazos do semestre, percentual de correção por disciplina.
- **Apoio:** provas prontas para imprimir, digitalizações com erro de processamento.
- **Admin:** saúde dos serviços e totais gerais (o que existe hoje).

Cada item é um link direto para a tela da ação (depende do AR-03).

### UX-03 — Correção por turma

**Problema:** a correção é feita prova por prova. Para corrigir a questão 3 de 40 alunos, o professor abre 40 telas.

**Como fazer:**

1. **Visão em grade:** tabela com uma linha por aluno e uma coluna por questão, mostrando a nota (ou "pendente"). Clicar numa célula abre aquela resposta.
2. **Correção por questão:** escolher a questão 3 e ver as respostas de todos os alunos em sequência, com o recorte da imagem (OCR-01) e o campo de nota. Corrigir assim é mais rápido e mais justo, porque o critério fica igual para todos.
3. **Atalhos de teclado:** `Enter` salva e vai para a próxima, `↑`/`↓` navegam, números digitam a nota.
4. Botão **Próxima prova pendente** na tela individual.
5. Salvamento automático de cada nota (sem precisar clicar em salvar no final), com indicador "salvo".

### UX-04 — Cadastro de estrutura acadêmica

**Problema:** não há tela para cursos, períodos e disciplinas, nem rota `POST /api/periods`. Sem o seed, o sistema não funciona.

**Como fazer:**

1. Rotas que faltam: `POST/PATCH/DELETE /api/periods`, `PATCH/DELETE /api/courses/:id` e `/api/subjects/:id`. Bloquear exclusão (409) quando houver materiais ou avaliações ligadas.
2. Tela em árvore: Curso → Períodos → Disciplinas, com botões de adicionar em cada nível.
3. Importação por CSV (`curso;periodo;disciplina`) para cadastrar a grade inteira de uma vez.

### UX-05 — Portal do aluno

**Problema:** hoje o portal é uma tela vazia com aviso. Na apresentação, é melhor esconder o perfil ou explicar que é um espaço reservado.

**Como fazer (depois do RN-07):** listar as provas do aluno com nota final, nota por questão e feedback do professor. Mostrar só quando o professor marcar a nota como **publicada** (novo campo `Submission.publishedAt`), para a nota não aparecer antes da hora. Opcional: botão "Pedir revisão" (FUT-06).

### UX-06 — Carregamento, erro e vazio

**Como fazer:** padronizar três componentes e usá-los em todas as telas:

- `<Loading />` com esqueleto (skeleton) no lugar do conteúdo;
- `<ErrorState onRetry />` com mensagem clara e botão "tentar de novo";
- `<EmptyState action />` explicando o que fazer ("Nenhuma prova ainda. Criar a primeira").

Com TanStack Query (AR-03), os estados `isLoading` e `isError` já vêm prontos. Mostrar mensagens de sucesso e erro de ações com toasts (ex.: `sonner`).

### UX-07 — Acessibilidade

**Como fazer:** rodar o Lighthouse (aba Accessibility) e o plugin `eslint-plugin-jsx-a11y`. Pontos típicos a conferir: todo campo com `<label>`, modais que prendem o foco e fecham com `Esc`, contraste mínimo de 4.5:1 nos textos, navegação completa só pelo teclado.

### UX-08 — Ações destrutivas

**Como fazer:** nas exclusões, pedir para digitar o nome do item (ou matrícula) antes de confirmar. Com o soft delete (RN-13), oferecer "Desfazer" por alguns segundos depois de excluir.

## Documentação

Os quatro documentos do repositório se contradizem em vários pontos, porque cada um foi escrito numa etapa diferente e os antigos não foram atualizados. Um professor que leia mais de um vai notar.

| Código | Problema | Onde | Correção |
| --- | --- | --- | --- |
| DOC-01 | Título diz "29 rotas", a tabela lista 35 | Relatório técnico §5.2 e §1.2 | Trocar para 35 |
| DOC-02 | multer `1.4.5-lts.1` num lugar, `lts.2` em outro | Relatório técnico §1.1 e §6.2 | Conferir no `package-lock.json` e usar a versão real |
| DOC-03 | Diz que o OCR "não é segmentado por questão" | ARCHITECTURE (IA e privacidade, Limites) e RELATORIO (Limites ainda existentes) | Remover; descrever a separação heurística e seus limites |
| DOC-04 | Diz que "não há telas CRUD de usuários nem OCR" e que o JWT tem segredo padrão | RELATORIO (Revisão funcional e segurança) | Remover (já corrigido) |
| DOC-05 | "Cadastro de avaliação com questão inicial" | README | "Avaliações com várias questões, criação manual, importação ou IA" |
| DOC-06 | Passo de migração errado, "descompacte", limite de 15 MB | README | Ver P0-02 |
| DOC-07 | Links `file:///home/gabriel/...` | Relatório técnico | Trocar por caminhos relativos (`server/src/index.ts`) |
| DOC-08 | Senhas de demo e "senha entregue ao solicitante" | README e RELATORIO | Remover (ver SEG-04) |
| DOC-09 | "Node 22.23.4 ou superior" | README | Conferir a exigência real do `officeparser` e registrar em `.nvmrc` e `engines` |

### Nova organização dos documentos

**Como fazer:**

1. **README.md** — só o essencial: o que é o sistema, como instalar e rodar, contas de teste (sem senha), links para os outros documentos.
2. **docs/ARCHITECTURE.md** — componentes, modelo de dados, fluxos e decisões técnicas. Os diagramas Mermaid do relatório técnico são bons e podem vir para cá.
3. **docs/API.md** (ou `/api/docs` gerado, ver AR-10) — a tabela de rotas e permissões.
4. **docs/decisions/** — um arquivo curto por decisão importante (ADR), ex.: `001-ia-desligada-por-padrao.md`, `002-validacao-humana-obrigatoria.md`. Formato: contexto, decisão, consequências.
5. **CHANGELOG.md** — substitui o RELATORIO-ANALISE, que hoje é um diário de sessões. Uma entrada por data com "Adicionado / Alterado / Corrigido".
6. **CONTRIBUTING.md** — o fluxo de trabalho da seção "Como usar este documento" (branches, commits, PR, checklist).
7. Regra para o grupo: **todo PR que muda comportamento atualiza a documentação no mesmo PR.** Isso evita que as contradições voltem.

## Funcionalidades futuras

São recursos novos que transformam o MVP num produto completo. Todos são P2 e dependem de itens P1 (indicados na coluna "Depende de").

| Código | Funcionalidade | Depende de | Esforço |
| --- | --- | --- | --- |
| FUT-01 | Banco de questões reutilizável | RN-01 | G |
| FUT-02 | Versões A/B embaralhadas | FUT-01, OCR-03 | M |
| FUT-03 | Exportar notas para o sistema acadêmico | RN-07 | P |
| FUT-04 | Análise estatística por questão | RN-07 | M |
| FUT-05 | Notificações por e-mail | — | M |
| FUT-06 | Pedido de revisão de nota pelo aluno | UX-05, RN-08 | M |
| FUT-07 | Comentários na revisão da prova | RN-01 | M |
| FUT-08 | Login institucional (SSO) | SEG-01 | G |
| FUT-09 | Prazos e calendário do semestre | — | M |
| FUT-10 | Provas adaptadas (acessibilidade) | FUT-01 | M |

### FUT-01 — Banco de questões

**Como fazer:**

1. Separar a questão da prova: modelo `QuestionBankItem` (enunciado, tipo, alternativas, gabarito, rubrica, `subjectId`, `topic`, `difficulty` de 1 a 5, `authorId`, `timesUsed`).
2. A `Question` da prova passa a ter `bankItemId?` e guarda uma **cópia** do conteúdo no momento da prova. Se a questão for corrigida depois no banco, a prova já aplicada não muda.
3. Tela de busca por disciplina, tema e dificuldade, com botão "Adicionar à prova".
4. **Gerador sem IA:** "montar prova com 8 objetivas e 2 discursivas da disciplina X, dificuldade média, sem repetir questões do semestre passado". Isso cumpre o REQ-02 de forma determinística.
5. Questões geradas pela IA ou importadas de arquivo entram no banco depois de aprovadas.

### FUT-02 — Versões A/B

**Como fazer:** ao gerar as provas da turma, sortear a ordem das questões e das alternativas por aluno, com uma semente (seed) guardada na `Submission`. O QR code (OCR-03) identifica a versão, e o sistema "desembaralha" na correção para comparar com o gabarito certo.

### FUT-03 — Exportar notas

**Como fazer:** botão "Exportar notas" na prova, gerando CSV e XLSX (`exceljs`) com matrícula, nome, nota por questão e nota final. Perguntar à secretaria qual formato o sistema acadêmico da UNIVC importa e criar um modelo de exportação específico.

### FUT-04 — Estatísticas por questão

**Como fazer:** para cada questão, calcular o percentual de acerto, a distribuição das alternativas marcadas e o índice de discriminação (acerto dos 27% melhores alunos menos acerto dos 27% piores). Questão com acerto muito baixo ou discriminação negativa provavelmente tem erro no enunciado ou no gabarito, e é candidata a anulação (RN-09). Mostrar num painel da prova, para o professor e o coordenador.

### FUT-05 — Notificações

**Como fazer:** `nodemailer` com SMTP da instituição, disparado por jobs da fila (OCR-06). Eventos: prova enviada para revisão (coordenador), prova devolvida ou aprovada (professor), prova liberada para impressão (apoio), digitalizações prontas para correção (professor), nota publicada (aluno). Cada usuário escolhe quais quer receber.

### FUT-06 — Revisão de nota

**Como fazer:** o aluno abre um pedido numa questão específica, com justificativa e dentro de um prazo configurável. O professor responde e, se mudar a nota, a alteração entra no histórico (RN-08) com o pedido como motivo.

### FUT-07 — Comentários na revisão

**Como fazer:** modelo `ReviewComment` ligado à avaliação (e opcionalmente a uma questão). O coordenador comenta direto na questão com problema em vez de escrever uma nota geral, e o professor marca cada comentário como resolvido.

### FUT-08 — Login institucional

**Como fazer:** verificar com a TI da UNIVC qual provedor usam (Google Workspace, Microsoft Entra ID). Implementar login OpenID Connect com `openid-client`, vinculando pelo e-mail institucional. Manter o login por senha só para o admin de emergência.

### FUT-09 — Prazos do semestre

**Como fazer:** modelo `AcademicTerm` (semestre, ano, datas de entrega das provas, data de aplicação, prazo de correção). O dashboard mostra o que está atrasado. Substitui os campos `defaultSemester` e `defaultYear` soltos em `SystemSetting`.

### FUT-10 — Provas adaptadas

**Como fazer:** marcar alunos com necessidades específicas (no cadastro do RN-07) e gerar para eles a prova com fonte ampliada, espaçamento maior ou tempo estendido anotado. O conteúdo e o gabarito continuam os mesmos.

## Roteiro e divisão do trabalho

A ordem abaixo respeita as dependências: primeiro a base que deixa o resto seguro de mexer (testes e estrutura), depois as regras de negócio, depois a correção automática. Cada fase tem cerca de duas semanas para um grupo de quatro pessoas em ritmo de faculdade.

1. **Fase 0 — Apresentação (hoje):** P0-01 a P0-07.
2. **Fase 1 — Base segura:** AR-05 (CI e lint), AR-04 (testes das funções puras e permissões), SEG-12 (config), SEG-04 (senhas), SEG-07 (portas), DOC (nova organização).
3. **Fase 2 — Estrutura:** AR-01 (back-end em módulos), AR-02 (Express 5), AR-03 (React Router e TanStack Query), AR-07 (logs).
4. **Fase 3 — Regras de negócio:** RN-01 a RN-06, RN-11, RN-14, UX-04 (telas de estrutura acadêmica).
5. **Fase 4 — Alunos e segurança:** RN-07 (alunos e turmas), RN-08 (histórico de nota), SEG-01, SEG-02, SEG-03, SEG-05, SEG-06, SEG-09.
6. **Fase 5 — Correção automática:** OCR-06 (fila), OCR-07, OCR-01 (áreas fixas), OCR-02 (OMR), OCR-03 (QR), OCR-04 (lote), OCR-08, UX-03 (correção por turma).
7. **Fase 6 — Piloto com uma turma real:** SEG-10 (LGPD), AR-08 e AR-09 (deploy e backup), UX-01, UX-02, UX-06. Aplicar uma prova real, medir quantas respostas o OCR acertou e ajustar.
8. **Fase 7 — Produto completo:** OCR-05 (manuscrito), itens FUT, RN-09, RN-10, RN-12, RN-13, RN-15, UX-05, UX-07, UX-08, AR-06, AR-10.

### Divisão sugerida por área

Cada pessoa fica dona de uma área: estuda aquele código a fundo, faz os itens dela e revisa os PRs que mexem nela. Isso também prepara o grupo para responder perguntas na apresentação.

| Área | Itens principais | Pessoa |
| --- | --- | --- |
| Infra, qualidade e segurança | AR-02, AR-04, AR-05, AR-07, AR-08, AR-09, SEG-\* |  |
| Back-end e regras de negócio | AR-01, RN-\*, FUT-01, FUT-03 |  |
| Front-end e UX | AR-03, AR-10, UX-\*, FUT-06, FUT-07 |  |
| OCR, PDF e correção | P0-05, OCR-\*, REQ-02, FUT-02, FUT-04 |  |

### Decisões para levar ao professor

Estas perguntas mudam o que será construído. Vale levar na apresentação ou mandar logo depois:

- [ ] A prova é por disciplina ou integrada do período (REQ-06)?
- [ ] Para as discursivas, a instituição aceita usar um serviço em nuvem para ler manuscrito, ou tudo precisa rodar localmente (OCR-05)?
- [ ] A IA externa para gerar provas pode ser usada? Com qual fornecedor e com qual contrato (REQ-02)?
- [ ] O professor pode aprovar a própria prova, ou sempre precisa de um coordenador (RN-05)?
- [ ] As provas podem ter cartão-resposta separado e QR code (OCR-02, OCR-03)?
- [ ] Qual sistema acadêmico a UNIVC usa, e em que formato ele importa notas (FUT-03)?
- [ ] Por quanto tempo as provas digitalizadas devem ser guardadas (SEG-10)?

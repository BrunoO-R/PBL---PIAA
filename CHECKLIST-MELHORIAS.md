# Checklist Mestre de Melhorias — PIAA

Este documento rastreia a implementação de todas as melhorias mapeadas em [PIAA — Plano de Melhorias e Guia de Implementação.md](./PIAA%20—%20Plano%20de%20Melhorias%20e%20Guia%20de%20Implementação.md).

**Legenda:**
- `[x]` Concluído, validado e enviado ao repositório
- `[ ]` Pendente de implementação
- **Prioridade:** `P0` (Antes da apresentação) · `P1` (Piloto / curto prazo) · `P2` (Produto completo)
- **Esforço:** `P` (pequeno) · `M` (médio) · `G` (grande)

---

## 1. Fase 0 — Prioridade Máxima para Apresentação (P0)

- [x] **P0-01** `(P0 · M)` — Testar instalação do zero em ambiente limpo Linux + PostgreSQL Docker + seeds *(validado em clone limpo)*
- [x] **P0-02** `(P0 · P)` — Corrigir passo a passo do `README.md`, adicionar script `prisma:deploy`, `.nvmrc` e `engines`
- [x] **P0-03** `(P0 · P)` — Impedir que erros `async` derrubem o servidor Express + handler central com tratamento de `ZodError`
- [x] **P0-04** `(P0 · P)` — Conceder `SEND_TO_SUPPORT` por padrão ao perfil `PROFESSOR` e ajustar ações da tabela de avaliações
- [x] **P0-05** `(P0 · M)` — Nota automática (pré-preenchida) para questões objetivas + botão "Confirmar todas as objetivas detectadas"
- [x] **P0-06** `(P0 · P)` — Limpar contradições, senhas expostas e caminhos locais da documentação (`DOC-01` a `DOC-09`)
- [x] **P0-07** `(P0 · P)` — Criar roteiro estruturado de demonstração (`docs/ROTEIRO-DEMO.md`) com divisão de falas e FAQ da banca

---

## 2. Alinhamento com os Requisitos Originais (REQ)

- [x] **REQ-01** `(Atendido)` — Cadastro de conteúdos organizados por curso, período e disciplina
- [ ] **REQ-02** `(P0/P1 · M)` — Desacoplar geração de provas da OpenAI via interface `AiProvider` (OpenAI / Ollama local / banco de questões)
- [x] **REQ-03** `(P0 · P)` — Permitir que o Professor revise e encaminhe a avaliação diretamente ao Apoio *(coberto por `P0-04`)*
- [x] **REQ-04** `(P0 · M)` — Correção automática das questões objetivas pela plataforma com conferência docente *(coberto por `P0-05`)*
- [ ] **REQ-05** `(P1/P2 · G)` — Transcrição confiável de discursivas manuscritas *(endereçado por `OCR-01` + `OCR-05`)*
- [ ] **REQ-06** `(Decisão)` — Confirmar com o professor se a prova semestral é por disciplina ou integrada por período/curso

---

## 3. Documentação (DOC)

- [x] **DOC-01** `(P0 · P)` — Corrigir contagem de rotas/handlers da API (35) no relatório técnico
- [x] **DOC-02** `(P0 · P)` — Unificar versão real instalada do `multer` na documentação conforme `package-lock.json`
- [x] **DOC-03** `(P0 · P)` — Atualizar `ARCHITECTURE.md` e `RELATORIO-ANALISE.md` sobre a segmentação heurística do OCR por questão
- [x] **DOC-04** `(P0 · P)` — Remover avisos defasados sobre ausência de CRUD de usuários, ausência de OCR e `JWT_SECRET` padrão fixo
- [x] **DOC-05** `(P0 · P)` — Atualizar descrição de avaliações no `README.md` (múltiplas questões, criação manual, importação e IA)
- [x] **DOC-06** `(P0 · P)` — Corrigir comando de migração (`prisma:deploy`), uso de `git clone` e limites de upload (15 MB / 20 MB) no `README.md`
- [x] **DOC-07** `(P0 · P)` — Substituir links absolutos locais (`file:///home/...`) por caminhos relativos do repositório
- [x] **DOC-08** `(P0 · P)` — Remover senhas em texto claro do `README.md` e `RELATORIO-ANALISE.md` (referenciar `seed.ts` / `seed-demo.ts`)
- [x] **DOC-09** `(P0 · P)` — Documentar requisito real de versão do Node.js e registrar em `.nvmrc` e `package.json`
- [ ] **DOC-10** `(P1 · M)` — Reorganizar documentação em `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/decisions/`, `CHANGELOG.md` e `CONTRIBUTING.md`

---

## 4. Regras de Negócio (RN)

- [x] **RN-01** `(P1 · G)` — Permitir edição de avaliação (`PUT /api/assessments/:id`, modal em modo edição e exibição de `reviewNotes`)
- [x] **RN-02** `(P1 · P)` — Permitir criar avaliação como rascunho (`DRAFT`) ou enviar direto para revisão (`PENDING_REVIEW`)
- [x] **RN-03** `(P1 · P)` — Corrigir permissão de `DRAFT → PENDING_REVIEW` para `CREATE_ASSESSMENTS` (autor) e exigir `reviewNotes` ao devolver
- [x] **RN-04** `(P1 · M)` — Criar permissão `VIEW_ANSWER_KEY` para controlar visibilidade do gabarito (incluindo `COORDENADOR`)
- [x] **RN-05** `(P1 · P)` — Impedir auto-aprovação da prova pelo próprio autor (`requireIndependentReview` configurável em `SystemSetting`)
- [x] **RN-06** `(P1 · P)` — Garantir apenas uma digitalização por aluno/prova (`@@unique([assessmentId, studentCode])` + substituição)
- [ ] **RN-07** `(P1 · G)` — Modelos `Student`, `ClassGroup` e `Enrollment`, importação CSV de alunos e autocomplete na digitalização
- [x] **RN-08** `(P1 · M)` — Histórico de alterações de notas pós-fechamento (`GradeChange` com motivo obrigatório)
- [ ] **RN-09** `(P2 · M)` — Suporte a anulação de questão (`Question.annulled`) e registro de aluno ausente (`ABSENT`)
- [ ] **RN-10** `(P2 · M)` — Permitir de 2 a 5 alternativas configuráveis (A–E) em questões objetivas
- [x] **RN-11** `(P1 · P)` — Migrar campos `points`, `awardedScore`, `suggestedScore` e `totalScore` de `Float` para `Decimal(5,2)`
- [x] **RN-12** `(P2 · M)` — Normalizar vínculo Curso ↔ Período ↔ Disciplina (validar consistência `period.courseId === courseId`)
- [ ] **RN-13** `(P2 · M)` — Implementar exclusão lógica (`deletedAt` / soft delete) em materiais, avaliações e digitalizações
- [ ] **RN-14** `(P1 · M)` — Vínculo formal Professor ↔ Disciplina no semestre (`TeachingAssignment`)
- [ ] **RN-15** `(P2 · M)` — Controlar escopo de listagens por permissões (`VIEW_ALL_MATERIALS`, `VIEW_ALL_SUBMISSIONS`)

---

## 5. OCR, PDF e Correção (OCR)

- [ ] **OCR-01** `(P1 · G)` — Folha de respostas com áreas fixas (`AnswerRegion`), marcadores de alinhamento nos 4 cantos e OCR por zona
- [ ] **OCR-02** `(P1 · G)` — Cartão-resposta com bolinhas (OMR) para leitura óptica determinística das questões objetivas
- [ ] **OCR-03** `(P1 · M)` — Provas nominais com QR Code por aluno/página e geração de PDF único da turma para impressão
- [ ] **OCR-04** `(P1 · M)` — Upload em lote do PDF escaneado da turma inteira (`POST /api/assessments/:id/submissions/batch`)
- [ ] **OCR-05** `(P2 · G)` — Interface `HandwritingRecognizer` com suporte a modelos HTR / multimodais em recortes de respostas
- [ ] **OCR-06** `(P1 · M)` — Processamento assíncrono de OCR em fila (`pg-boss` no PostgreSQL + worker dedicado)
- [x] **OCR-07** `(P1 · P)` — Centralizar detecção da alternativa marcada no servidor (`option-detection.ts` + `Answer.selectedOptionLabel`)
- [x] **OCR-08** `(P1 · M)` — Mascarar dados pessoais (nome, matrícula, CPF, e-mail, telefone) antes de chamadas à IA externa

---

## 6. Segurança e LGPD (SEG)

- [ ] **SEG-01** `(P1 · M)` — Migrar JWT de `localStorage` para cookie `HttpOnly` (`SameSite=Lax`) com proteção CSRF (`X-Requested-With`)
- [x] **SEG-02** `(P1 · M)` — Invalidar sessões no logout e na troca de senha com `User.tokenVersion` (`POST /api/auth/logout`)
- [x] **SEG-03** `(P1 · P)` — Rate limit dedicado em `/api/auth/login` e bloqueio temporário após falhas consecutivas
- [x] **SEG-04** `(P0/P1 · P)` — Troca obrigatória de senha inicial (`mustChangePassword`), política mínima de 10 caracteres e bloqueio do seed demo em produção
- [x] **SEG-05** `(P1 · P)` — Restringir impersonation estritamente a `NODE_ENV === 'development'` e bloquear ações destrutivas durante visualização
- [ ] **SEG-06** `(P1 · M)` — Upload seguro (`multer@2`, validação de assinatura real `file-type`, UUID no disco e limpeza de arquivos órfãos)
- [x] **SEG-07** `(P1 · P)` — Restringir portas locais a `127.0.0.1` no `docker-compose.yml` e no script `dev` do Vite (`dev:lan` separado)
- [ ] **SEG-08** `(P1 · M)` — Atualização planejada de dependências com alertas no `npm audit` (`prisma`, `zod`, `multer`) + Dependabot
- [ ] **SEG-09** `(P1 · M)` — Tabela imutável `AuditLog` para ações críticas e painel de auditoria exclusivo para `ADMIN`
- [ ] **SEG-10** `(P1 · M)` — Política LGPD de retenção automática de scans (`scanRetentionDays`), exportação de dados do titular e aviso de privacidade
- [ ] **SEG-11** `(P2 · P)` — Empacotar fontes localmente (`@fontsource/dm-sans` e `@fontsource/manrope`) removendo dependência do Google Fonts
- [x] **SEG-12** `(P1 · P)` — Validação centralizada de variáveis de ambiente na inicialização (`server/src/config.ts` com Zod)

---

## 7. Arquitetura, Testes e Infraestrutura (AR)

- [ ] **AR-01** `(P1 · G)` — Modularizar o back-end em `app.ts`, `server.ts`, `middlewares/` e `modules/` por domínio
- [ ] **AR-02** `(P1 · M)` — Migrar back-end de Express 4 para Express 5
- [ ] **AR-03** `(P1 · G)` — Estruturar front-end com `react-router-dom` e `@tanstack/react-query`
- [x] **AR-04** `(P1 · G)` — Suíte de testes automatizados (unitários e integração de API/RBAC com `node:test` + `tsx`)
- [x] **AR-05** `(P1 · P)` — Configurar checagem de tipos (`npm run typecheck`) e workflow de CI no GitHub Actions (`.github/workflows/ci.yml`)
- [ ] **AR-06** `(P1 · M)` — Paginação e filtros nas listagens da API + índices de busca no banco
- [ ] **AR-07** `(P1 · P)` — Logs estruturados com `pino` / `pino-http` e correlação por `X-Request-Id`
- [ ] **AR-08** `(P2 · M)` — Dockerfiles multi-stage (`client` e `server`) e `docker-compose.prod.yml` completo
- [ ] **AR-09** `(P2 · M)` — Abstração `FileStorage` (Local / S3-MinIO) e rotina automatizada de backup
- [ ] **AR-10** `(P2 · M)` — Workspace `shared/` com contratos Zod compartilhados e/ou documentação OpenAPI em `/api/docs`

---

## 8. Experiência de Uso e Acessibilidade (UX)

- [x] **UX-01** `(P1 · P)` — Status de correção acessíveis sem depender apenas de cor (ícones `Check`, `X`, `HelpCircle` + rótulos claros)
- [ ] **UX-02** `(P1 · M)` — Dashboard personalizado por perfil com fila de ações pendentes
- [ ] **UX-03** `(P1 · G)` — Correção por turma (visão em grade aluno × questão, correção sequencial por questão, atalhos e auto-save)
- [x] **UX-04** `(P1 · M)` — Gestão visual completa de Cursos, Períodos e Disciplinas + importação via CSV
- [ ] **UX-05** `(P2 · M)` — Portal do aluno com visualização de notas publicadas (`publishedAt`) e feedback por questão
- [ ] **UX-06** `(P1 · M)` — Padronizar componentes `<Loading />` (skeleton), `<ErrorState />`, `<EmptyState />` e notificações toast
- [ ] **UX-07** `(P2 · M)` — Auditoria de acessibilidade (`jsx-a11y`, Lighthouse, foco preso em modais, tecla `Esc` e contraste ≥ 4.5:1)
- [ ] **UX-08** `(P2 · P)` — Confirmação reforçada para exclusões críticas e opção temporária de "Desfazer"

---

## 9. Funcionalidades Futuras (FUT — P2)

- [ ] **FUT-01** `(P2 · G)` — Banco de questões reutilizável (`QuestionBankItem`) e gerador determinístico de provas sem IA
- [ ] **FUT-02** `(P2 · M)` — Geração de versões A/B embaralhadas com desembaralhamento automático na correção
- [ ] **FUT-03** `(P2 · P)` — Exportação de notas da turma em CSV e XLSX compatíveis com o sistema acadêmico
- [ ] **FUT-04** `(P2 · M)` — Painel de estatísticas por questão (taxa de acerto, distribuição por alternativa e índice de discriminação)
- [ ] **FUT-05** `(P2 · M)` — Notificações transacionais por e-mail (`nodemailer` integrado à fila de jobs)
- [ ] **FUT-06** `(P2 · M)` — Solicitação formal de revisão de nota pelo estudante dentro de prazo configurável
- [ ] **FUT-07** `(P2 · M)` — Comentários pontuais por questão durante a revisão da avaliação (`ReviewComment`)
- [ ] **FUT-08** `(P2 · G)` — Login institucional integrado via SSO / OpenID Connect
- [ ] **FUT-09** `(P2 · M)` — Gestão de calendário e prazos do período letivo (`AcademicTerm`)
- [ ] **FUT-10** `(P2 · M)` — Emissão de provas adaptadas (fonte ampliada, espaçamento expandido e tempo estendido)

---

## 10. Decisões Pendentes de Alinhamento Institucional / Professor

- [ ] A avaliação semestral é por disciplina individual ou interdisciplinar/integrada por período (`REQ-06`)?
- [ ] É permitido usar serviço em nuvem para leitura de manuscritos ou tudo deve permanecer 100% local (`OCR-05`)?
- [ ] Qual provedor/contrato de IA será homologado institucionalmente para geração de questões (`REQ-02`)?
- [ ] O professor autor pode aprovar a própria prova em disciplinas com docente único ou sempre exige coordenação (`RN-05`)?
- [ ] A prova impressa pode adotar folha de respostas padronizada com bolinhas (OMR) e QR Code (`OCR-02`, `OCR-03`)?
- [ ] Qual formato de planilha/arquivo o sistema acadêmico da UNIVC utiliza para importação de notas (`FUT-03`)?
- [ ] Qual o prazo oficial de guarda das provas digitalizadas antes do descarte automático (`SEG-10`)?

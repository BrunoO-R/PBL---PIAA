# Relatório Técnico e Funcional Completo — PIAA (Plataforma Integrada de Avaliação Acadêmica)

> [!NOTE]
> Este relatório foi produzido após auditoria linha a linha de todos os arquivos do repositório (`/home/gabriel/dev/PBL---PIAA`), incluindo front-end React/TypeScript/CSS, back-end Express/Prisma/serviços, todas as 5 migrações SQL, scripts de seed, infraestrutura Docker, dependências e testes ponta a ponta executados em ambiente local ativo.

---

## 1. Visão Geral do Projeto

O **PIAA (Plataforma Integrada de Avaliação Acadêmica)** é uma aplicação web full-stack desenvolvida para a **UNIVC · Centro Universitário Vale do Cricaré** com o objetivo de centralizar e padronizar todo o ciclo de avaliação acadêmica:

1. **Organização de conteúdos didáticos** por curso, período e disciplina, com extração automática de texto.
2. **Elaboração e revisão de avaliações** (manual, por importação de arquivo ou assistida por IA opcional).
3. **Fluxo formal de aprovação e encaminhamento ao apoio acadêmico**, com geração de prova em PDF sem gabarito.
4. **Recebimento e digitalização de provas respondidas**, com **OCR local em português** e separação heurística das respostas por questão.
5. **Conferência, correção e validação docente obrigatória**, onde nenhuma nota é fechada automaticamente por OCR ou IA.
6. **Governança de acessos**, com 5 perfis, matriz dinâmica de 13 permissões no banco, configurações institucionais e visualização temporária de perfis para testes administrativos.

### 1.1 Stack Tecnológica

| Camada | Tecnologias e Versões |
| --- | --- |
| **Monorepo** | npm workspaces (`client`, `server`) + `concurrently ^9.2.5` |
| **Front-end** | React `18.3.1`, React DOM `18.3.1`, TypeScript `5.7.3`, Vite `6.0.7` (resolvido `6.4.6`), `@vitejs/plugin-react ^4.3.4`, `lucide-react ^0.468.0` |
| **Back-end** | Node.js (runtime testado `v24.11.1`), Express `^4.21.2`, TypeScript `5.7.3`, `tsx ^4.19.2`, Zod `^3.24.1` |
| **Banco de Dados e ORM** | PostgreSQL `16-alpine` (Docker), Prisma CLI e `@prisma/client ^6.19.3` |
| **Autenticação e Segurança** | `jsonwebtoken ^9.0.2` (HS256), `bcryptjs ^2.4.3` (custo 12), `helmet ^8.0.0`, `cors ^2.8.5`, `express-rate-limit ^7.5.0` |
| **Uploads, PDF e OCR** | `multer ^1.4.5-lts.1`, `pdfkit 0.21.0`, `officeparser 8.9.0`, `tesseract.js` (via officeparser) + `@tesseract.js-data/por 1.0.0` (idioma PT-BR 100% offline) |
| **IA Externa (Opcional)** | Integração HTTP nativa (`fetch`) com **OpenAI Responses API** (`https://api.openai.com/v1/responses`), desligada por padrão (`AI_PROVIDER=none`) |

### 1.2 Mapa Completo de Arquivos do Repositório

- **Raiz**:
  - [package.json](file:///home/gabriel/dev/PBL---PIAA/package.json) — workspaces e scripts globais (`dev`, `dev:server`, `dev:client`, `build`).
  - [docker-compose.yml](file:///home/gabriel/dev/PBL---PIAA/docker-compose.yml) — container `piaa-postgres` (`postgres:16-alpine`) com volume persistente `piaa_data`.
  - [README.md](file:///home/gabriel/dev/PBL---PIAA/README.md), [ARCHITECTURE.md](file:///home/gabriel/dev/PBL---PIAA/ARCHITECTURE.md), [RELATORIO-ANALISE.md](file:///home/gabriel/dev/PBL---PIAA/RELATORIO-ANALISE.md) — documentação funcional e histórico técnico.
  - [.gitignore](file:///home/gabriel/dev/PBL---PIAA/.gitignore) — ignora `node_modules`, `.env*`, `dist` e `server/uploads/*`.
  - `output/pdf/piaa-prova-respondida-teste-digitalizacao.pdf` — PDF de exemplo para teste de digitalização/upload.
- **Back-end (`server/`)**:
  - [server/src/index.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/index.ts) — servidor Express, middlewares de segurança, autenticação/RBAC e todas as 29 rotas REST.
  - [server/src/services/documents.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/documents.ts) — extração de texto (PDF/DOCX/PPTX) e OCR local em português.
  - [server/src/services/assessment-import.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/assessment-import.ts) — parser de provas importadas para extrair questões, alternativas e gabarito.
  - [server/src/services/answer-segmentation.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/answer-segmentation.ts) — segmentação heurística de transcrições OCR por questão.
  - [server/src/services/assessment-generator.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/assessment-generator.ts) — cliente OpenAI Responses API com JSON Schema estrito para geração de questões e sugestões de correção.
  - [server/src/services/permissions.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/permissions.ts) — catálogo das 13 permissões e permissões padrão por perfil.
  - [server/prisma/schema.prisma](file:///home/gabriel/dev/PBL---PIAA/server/prisma/schema.prisma) — 12 modelos, 6 enums e 5 migrações incrementais em `server/prisma/migrations/`.
  - [server/prisma/seed.ts](file:///home/gabriel/dev/PBL---PIAA/server/prisma/seed.ts) e [server/prisma/seed-demo.ts](file:///home/gabriel/dev/PBL---PIAA/server/prisma/seed-demo.ts) — carga inicial e dados demonstrativos com PDFs sintéticos.
- **Front-end (`client/`)**:
  - [client/vite.config.ts](file:///home/gabriel/dev/PBL---PIAA/client/vite.config.ts) — servidor Vite com proxy `/api → http://127.0.0.1:3333`.
  - [client/index.html](file:///home/gabriel/dev/PBL---PIAA/client/index.html), [client/src/main.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/main.tsx), [client/src/vite-env.d.ts](file:///home/gabriel/dev/PBL---PIAA/client/src/vite-env.d.ts).
  - [client/src/App.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/App.tsx) — shell principal, estado global, dashboard, avaliações, materiais, digitalizações/correção, modais e impersonation.
  - [client/src/LoginPanel.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/LoginPanel.tsx) — tela de login institucional em tela dividida com logo UNIVC (`client/public/assets/univc-logo.png`).
  - [client/src/UsersPage.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/UsersPage.tsx) e [client/src/UserFormModal.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/UserFormModal.tsx) — listagem e cadastro/edição de usuários.
  - [client/src/SystemSettingsPage.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/SystemSettingsPage.tsx) — parâmetros institucionais, toggle de OCR local e monitor de serviços.
  - [client/src/RolePermissionsPage.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/RolePermissionsPage.tsx) — matriz visual de permissões editáveis por perfil.
  - [client/src/StudentPortal.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/StudentPortal.tsx) — portal isolado para perfil `STUDENT`.
  - [client/src/styles.css](file:///home/gabriel/dev/PBL---PIAA/client/src/styles.css), [client/src/theme.css](file:///home/gabriel/dev/PBL---PIAA/client/src/theme.css), [client/src/login.css](file:///home/gabriel/dev/PBL---PIAA/client/src/login.css) — design system responsivo com identidade visual verde institucional UNIVC.

---

## 2. Arquitetura do Sistema

```mermaid
flowchart LR
  User["Usuário (Navegador)"] --> Vite["Front-end React + Vite (:5173)"]
  Vite -- "Proxy /api/*" --> API["API Express + TypeScript (127.0.0.1:3333)"]

  subgraph Backend["Camada Back-end (server/)"]
    API --> Auth["Auth JWT HS256 + RBAC Dinâmico"]
    API --> Upload["Multer (Disk Storage)"]
    API --> DocSvc["documents.ts (OfficeParser + Tesseract PT-BR)"]
    API --> ImportSvc["assessment-import.ts (Parser de Questões)"]
    API --> SegSvc["answer-segmentation.ts (Segmentação OCR)"]
    API --> PdfSvc["PDFKit (Prova sem Gabarito)"]
    API --> AiSvc["assessment-generator.ts (Opcional)"]
    API --> Prisma["Prisma ORM Client"]
  end

  Upload --> Disk["Disco Local (server/uploads/)"]
  DocSvc --> Disk
  Prisma --> PG["PostgreSQL 16 (piaa-postgres :5432)"]
  AiSvc -. "Somente se AI_PROVIDER=openai" .-> OpenAI["OpenAI Responses API"]
```

### Princípios Arquiteturais Adotados
- **Comunicação via Proxy em Desenvolvimento**: o cliente usa `/api` como base padrão (`import.meta.env.VITE_API_URL || '/api'`), e o Vite redireciona para `http://127.0.0.1:3333`, eliminando problemas de CORS e resolução IPv6/IPv4 entre `localhost` e `127.0.0.1`.
- **Processamento Documental 100% Local por Padrão**: tanto a extração de PDF/DOCX/PPTX quanto o OCR em português executam no servidor sem baixar ativos da internet (`allowRemoteAssets: false`, usando o pacote local `@tesseract.js-data/por`).
- **Privacidade-First para IA**: o provedor externo nasce desligado (`AI_PROVIDER=none`). Quando habilitado explicitamente no `server/.env`, a chave nunca entra no banco nem é exposta ao front-end; na sugestão de correção, nome e matrícula do estudante são omitidos do payload enviado à OpenAI, e o parâmetro `store: false` é enviado à API Responses.
- **Validação Humana Obrigatória**: nenhuma nota sugerida ou alternativa reconhecida por OCR fecha a nota automaticamente; o status `GRADED` só é atingido quando um usuário com `REVIEW_ANSWERS` valida explicitamente a nota de **todas** as questões.

---

## 3. Catálogo Completo de Funcionalidades

### 3.1 Autenticação, Sessão e Modo "Testar Perfil" (Impersonation)
- **Login flexível**: aceita e-mail completo (`teste@piaa.local`) ou apenas o identificador antes do `@` (`Teste` → normalizado para `teste@piaa.local`).
- **Verificação de sessão em tempo real**: em toda requisição autenticada, o middleware `auth` valida o JWT (`HS256`) e consulta o usuário no PostgreSQL para verificar `active === true` e o `role` atual. Assim, desativar ou alterar o perfil de uma conta surte efeito imediato sobre tokens já emitidos.
- **Visualização temporária por perfil (ADMIN)**:
  - Disponível exclusivamente quando `PIAA_ENABLE_ADMIN_IMPERSONATION=true` e `NODE_ENV !== 'production'`.
  - Exibe um seletor **Testar perfil** no cabeçalho listando todas as contas ativas não-administradoras.
  - Gera um token JWT de **30 minutos** contendo `impersonatedBy: adminId`.
  - Aplica as permissões reais do usuário alvo (bloqueando acesso a rotas de `ADMIN`).
  - Se o administrador original for desativado ou perder o papel `ADMIN`, a sessão temporária é revogada imediatamente.
  - O front-end salva backup da sessão do admin em `sessionStorage` e exibe um banner amarelo fixo com botão **Voltar ao administrador**.

### 3.2 Perfis de Acesso (RBAC) e Matriz Configurável de Permissões
O sistema possui **5 perfis** (`Role`) e **13 permissões granulares** (`PermissionKey`):

| Permissão (`PermissionKey`) | Descrição | ADMIN | PROFESSOR (padrão) | APOIO (padrão) | COORDENADOR (padrão) | STUDENT |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| `VIEW_DASHBOARD` | Consultar indicadores gerais | Fixo ✓ | ✓ | ✓ | ✓ | ✗ |
| `VIEW_MATERIALS` | Ver materiais, disciplinas e cursos | Fixo ✓ | ✓ | ✓ | ✓ | ✗ |
| `MANAGE_MATERIALS` | Enviar e remover materiais acadêmicos | Fixo ✓ | ✓ | ✗ | ✓ | ✗ |
| `MANAGE_COURSES` | Criar cursos e disciplinas | Fixo ✓ | ✗ | ✗ | ✗ | ✗ |
| `VIEW_ASSESSMENTS` | Consultar avaliações acadêmicas | Fixo ✓ | ✓ | ✓ | ✓ | ✗ |
| `CREATE_ASSESSMENTS` | Criar/importar avaliações | Fixo ✓ | ✓ | ✗ | ✓ | ✗ |
| `REVIEW_ASSESSMENTS` | Revisar, aprovar ou devolver avaliações | Fixo ✓ | ✓ | ✗ | ✓ | ✗ |
| `SEND_TO_SUPPORT` | Encaminhar avaliações aprovadas ao apoio / concluir | Fixo ✓ | ✗ | ✓ | ✓ | ✗ |
| `DOWNLOAD_ASSESSMENTS` | Baixar PDF da prova sem gabarito | Fixo ✓ | ✓ | ✓ | ✓ | ✗ |
| `VIEW_SUBMISSIONS` | Ver digitalizações e abrir PDF da prova respondida | Fixo ✓ | ✓ | ✓ | ✓ | ✗ |
| `UPLOAD_SCANS` | Enviar PDFs de provas respondidas | Fixo ✓ | ✗ | ✓ | ✗ | ✗ |
| `REVIEW_ANSWERS` | Editar transcrições, notas e feedback | Fixo ✓ | ✓ | ✗ | ✓ | ✗ |
| `USE_AI` | Gerar questões e pedir sugestões de correção | Fixo ✓ | ✓ | ✗ | ✓ | ✗ |

**Regras de Integridade da Matriz (`PUT /api/admin/permissions`)**:
- `ADMIN` tem acesso total fixo e não pode ser reduzido.
- `STUDENT` é bloqueado na interface e na API (não editável), mantendo isolamento total das áreas internas.
- Dependências validadas no servidor (retorna `400` se violadas):
  - `MANAGE_MATERIALS` → exige `VIEW_MATERIALS`
  - `MANAGE_COURSES` → exige `VIEW_MATERIALS`
  - `CREATE_ASSESSMENTS` → exige `VIEW_ASSESSMENTS` e `VIEW_MATERIALS`
  - `REVIEW_ASSESSMENTS`, `SEND_TO_SUPPORT`, `DOWNLOAD_ASSESSMENTS` → exigem `VIEW_ASSESSMENTS`
  - `UPLOAD_SCANS` → exige `VIEW_ASSESSMENTS` e `VIEW_SUBMISSIONS`
  - `REVIEW_ANSWERS` → exige `VIEW_SUBMISSIONS`
  - `USE_AI` → exige `CREATE_ASSESSMENTS` **ou** `REVIEW_ANSWERS`

### 3.3 Dashboard (Visão Geral)
- Exibe 4 cartões de indicadores (`courses`, `subjects`, `contents`, `assessments`), contador destacado de avaliações `PENDING_REVIEW`, resumo visual das 4 etapas do fluxo acadêmico, badge do semestre padrão vigente, ações rápidas condicionadas às permissões do usuário e tabela das 5 avaliações mais recentes.
- Usuários sem `VIEW_DASHBOARD` são redirecionados automaticamente no front-end para a primeira aba permitida (`assessments`, `contents`, `submissions` ou `settings`).

### 3.4 Estrutura Acadêmica (Cursos, Períodos e Disciplinas)
- Modelagem hierárquica: `Course` → `Period` → `Subject`.
- API oferece leitura (`GET /api/courses`, `GET /api/subjects`) e criação (`POST /api/courses`, `POST /api/subjects` sob `MANAGE_COURSES`).
- *Observação*: ainda não há tela visual CRUD para cursos/períodos/disciplinas nem rota `POST /api/periods` na API; a estrutura inicial é cadastrada via `seed.ts` ou diretamente no banco.

### 3.5 Biblioteca de Materiais (`Content`)
- **Cadastro com upload opcional**: aceita PDF, DOCX e PPTX até **15 MB**.
- **Extração automática de texto**: ao enviar arquivo, executa `extractDocumentText(path, false)` via `officeparser` (até 250.000 caracteres) e registra `extractionStatus` (`NOT_REQUIRED`, `PENDING`, `PROCESSED` ou `FAILED`), `extractedAt` e eventual `extractionError`.
- **Escopo por perfil**: professores visualizam e removem apenas os próprios materiais; `ADMIN`, `COORDENADOR` e `APOIO` (com permissão) visualizam todos.
- **Segurança de arquivo**: o caminho físico (`filePath`) nunca é exposto na listagem; o arquivo original é servido apenas via `GET /api/contents/:id/file` com verificação de autenticação, permissão, autoria, contenção de diretório (`resolveUploadPath`) e cabeçalho `Content-Disposition` compatível com UTF-8 (RFC 5987).
- **Prévia de conteúdo**: modal exibe descrição e texto extraído completo, com botão para abrir o documento original em nova aba.
- **Exclusão**: remove o registro no banco e apaga o arquivo no disco; avaliações que utilizaram aquele material como fonte permanecem preservadas.

### 3.6 Elaboração, Importação, Geração e Gestão de Avaliações (`Assessment`)
- **Três modos de criação no modal de nova avaliação**:
  1. **Montar manualmente**: formulário dinâmico com N questões, alternando entre `OBJECTIVE` (4 alternativas A–D + gabarito) e `ESSAY` (critérios de correção/`rubric`), com pontuação decimal (`step="0.1"`). Vincula automaticamente os materiais com texto extraído da disciplina como `sourceContents`.
  2. **Importar arquivo**: envia PDF, DOCX ou PPTX para `POST /api/assessments/import`, extrai texto (com OCR se habilitado), executa `parseAssessmentText` para identificar questões numeradas (`1.`, `Questão 2:`), alternativas (`A)`, `B)`, `C)`, `D)`) e bloco de gabarito (`Gabarito: 1-A, 2-C`), limpa o arquivo temporário imediatamente e preenche o formulário manual para revisão docente antes de salvar.
  3. **Gerar com materiais (IA opcional)**: envia texto extraído de até 20 materiais da disciplina (limite agregado de 120.000 caracteres) para OpenAI Responses API com JSON Schema estrito, validando contagem exata de objetivas/discursivas, 4 alternativas com exatamente 1 correta nas objetivas e 0 alternativas nas discursivas. Fica desabilitado na UI e retorna `503` na API enquanto `AI_PROVIDER=none`.
- **Visibilidade e proteção de gabarito**:
  - Professores com `VIEW_ASSESSMENTS` visualizam avaliações próprias e de outros autores (coordenação/admin) para trabalho colaborativo.
  - `answerKey`, `rubric` e `option.isCorrect` são enviados **somente** para `ADMIN` e `PROFESSOR`; para `APOIO` e `COORDENADOR`, são removidos no back-end antes da serialização JSON.
- **Prévia completa (`Ver conteúdo`)**: modal mostra enunciados, alternativas, gabarito (se permitido), rubrica e botão direto **Aprovar avaliação** quando em `PENDING_REVIEW`.
- **Download em PDF sem gabarito (`GET /api/assessments/:id/download`)**: gera PDF sob demanda com `PDFKit` contendo cabeçalho UNIVC/PIAA, metadados da disciplina/semestre, questões numeradas, alternativas A–D para objetivas e linhas para escrita nas discursivas — **sem** gabarito nem critérios. Para `APOIO`, só é liberado a partir de `APPROVED`.
- **Busca e exclusão**: busca instantânea por título/disciplina; exclusão restrita a `ADMIN` e bloqueada (`409 Conflict`) caso existam provas digitalizadas vinculadas.

### 3.7 Provas Digitalizadas, OCR Local e Conferência Docente (`Submission` & `Answer`)
- **Upload da prova digitalizada (`POST /api/assessments/:id/submissions`)**:
  - Aceita apenas `application/pdf` até **20 MB**, exigindo `studentCode` (matrícula/código) e opcionalmente `studentName`.
  - Para `APOIO`, só aceita avaliações em `SENT_TO_SUPPORT` ou `COMPLETED`.
  - Consulta `SystemSetting.localOcrEnabled` (com fallback para env `LOCAL_OCR_ENABLED`) e executa extração + OCR local em português (`tesseract.js` + `@tesseract.js-data/por`).
  - Executa `segmentAnswersByQuestion(transcriptionText, exam.questions)` para tentar preencher automaticamente a resposta de cada questão.
  - Define status `OCR_REVIEW` (quando há texto reconhecido) ou `NEEDS_REVIEW` (quando o OCR não extrai texto ou falha), criando 1 registro `Answer` com `needsHumanReview: true` para cada questão da prova.
- **Interface de Conferência Lado a Lado**:
  - Cabeçalho com identificação do aluno, avaliação, status (`Aguardando conferência` ou `Corrigida`), badge verde de **Nota final: X/Y** quando `GRADED`, botão **Abrir PDF** (autenticado via `fetch` + `Blob URL`) e **Remover** (somente `ADMIN`, apaga banco + PDF mantendo a avaliação).
  - Caixa editável de **Texto completo reconhecido pelo OCR (referência)**.
  - Grid em 2 colunas por questão (empilhado em telas ≤ 760px):
    - **Esquerda (Questão)**: enunciado, pontuação, alternativas A–D com badge `Gabarito` (para `ADMIN`/`PROFESSOR`) ou tag `Discursiva`.
    - **Direita (Resposta do aluno)**:
      - Nas objetivas, o helper `studentMarkedOption` analisa a transcrição da resposta e exibe um **cartão destacado com a letra em fonte grande e negrito**:
        - **Verde (`correct`)**: coincide com o gabarito do professor.
        - **Vermelho (`incorrect`)**: diverge do gabarito do professor.
        - **Amarelo (`unknown`)**: OCR não identificou alternativa com segurança — orienta conferir o PDF.
      - Faixa amarela de **Sugestão IA** (somente exibida quando `suggestedScore !== null`, mostrando nota sugerida, % de confiança, alternativa e feedback).
      - Textarea editável da **Resposta escrita do aluno**.
      - Input numérico de **Nota validada** (`0` até `question.points`).
- **Sugestão de Correção por IA (`POST /api/submissions/:id/ai-suggestions`)**:
  - Exige `REVIEW_ANSWERS` + `USE_AI`, provedor ativo e todas as respostas transcritas (não vazias).
  - Valida integridade da resposta da IA (1 sugestão por resposta, nota ≤ pontuação máxima, alternativa existente) antes de persistir em transação Prisma, mantendo `needsHumanReview: true`.
- **Fechamento da Correção (`PATCH /api/submissions/:id/review`)**:
  - Salva transcrições e notas validadas, registrando `reviewedById` e `reviewedAt`.
  - Calcula automaticamente `totalScore` e muda o status da submissão para `GRADED` **somente quando todas as respostas** têm `awardedScore !== null` e `needsHumanReview === false`. Caso contrário, mantém `OCR_REVIEW`.

### 3.8 Gestão de Usuários, Configurações e Portal do Aluno
- **Usuários (`UsersPage` / `UserFormModal`)**: exclusivo `ADMIN`. Permite criar, editar (nome, e-mail, perfil, redefinição opcional de senha ≥ 8 caracteres), ativar/desativar e excluir contas. Proteções: o administrador não pode desativar, rebaixar nem excluir a própria conta; excluir usuário com materiais ou avaliações associadas converte automaticamente em **desativação** (`active = false`) para preservar integridade histórica.
- **Configurações (`SystemSettingsPage`)**: exclusivo `ADMIN`. Edita `institutionName`, `defaultSemester`, `defaultYear` e `localOcrEnabled` (tabela singleton `SystemSetting` id=`main`), além de exibir painel de saúde em tempo real (API, PostgreSQL via `SELECT 1`, OCR local e estado da IA externa).
- **Portal do Aluno (`StudentPortal`)**: interface isolada para contas `STUDENT`, exibindo boas-vindas, e-mail da conta e aviso institucional de que a consulta de provas/notas depende de futura vinculação acadêmica. Todas as rotas internas retornam `403`.

---

## 4. Fluxos Completos Ponta a Ponta

### 4.1 Máquina de Estados da Avaliação (`AssessmentStatus`)

```mermaid
stateDiagram-v2
  [*] --> DRAFT: "Rascunho (schema)"
  [*] --> PENDING_REVIEW: "POST /api/assessments ou /generate"
  DRAFT --> PENDING_REVIEW: "REVIEW_ASSESSMENTS"
  PENDING_REVIEW --> APPROVED: "REVIEW_ASSESSMENTS"
  PENDING_REVIEW --> DRAFT: "REVIEW_ASSESSMENTS (devolver)"
  APPROVED --> SENT_TO_SUPPORT: "SEND_TO_SUPPORT"
  APPROVED --> PENDING_REVIEW: "REVIEW_ASSESSMENTS (reabrir)"
  SENT_TO_SUPPORT --> COMPLETED: "SEND_TO_SUPPORT"
  SENT_TO_SUPPORT --> APPROVED: "REVIEW_ASSESSMENTS (retornar)"
  COMPLETED --> [*]
```

| Status Atual | Destinos Permitidos | Permissão Exigida | Observação |
| --- | --- | --- | --- |
| `DRAFT` | `PENDING_REVIEW` | `REVIEW_ASSESSMENTS` | Grava `reviewedById` e `reviewedAt` |
| `PENDING_REVIEW` | `APPROVED`, `DRAFT` | `REVIEW_ASSESSMENTS` | Aprovação registra revisor e timestamp |
| `APPROVED` | `SENT_TO_SUPPORT` (`SEND_TO_SUPPORT`) ou `PENDING_REVIEW` (`REVIEW_ASSESSMENTS`) | Conforme destino | Libera download do PDF para `APOIO` |
| `SENT_TO_SUPPORT` | `COMPLETED` (`SEND_TO_SUPPORT`) ou `APPROVED` (`REVIEW_ASSESSMENTS`) | Conforme destino | Libera upload de digitalizações para `APOIO` |
| `COMPLETED` | *(nenhum)* | — | Estado final imutável (`409` em novas transições) |

### 4.2 Fluxo Acadêmico Completo (Sequência Ponta a Ponta)

```mermaid
sequenceDiagram
  autonumber
  actor Prof as "Professor"
  actor Coord as "Coordenador"
  actor Apoio as "Apoio Acadêmico"
  participant API as "API Express + Serviços"
  participant DB as "PostgreSQL + Uploads"
  participant IA as "OpenAI API (Opcional)"

  Prof->>API: "POST /api/contents (PDF/DOCX/PPTX)"
  API->>API: "OfficeParser extrai texto local"
  API->>DB: "Salva Content (status=PROCESSED) + arquivo"

  alt "Criação Manual ou Importação"
    Prof->>API: "POST /api/assessments/import (opcional)"
    API-->>Prof: "Questões e gabarito pré-preenchidos"
    Prof->>API: "POST /api/assessments"
  else "Geração Assistida (se AI_PROVIDER=openai)"
    Prof->>API: "POST /api/assessments/generate"
    API->>IA: "Envia textos dos materiais da disciplina"
    IA-->>API: "JSON estruturado validado por Zod"
  end
  API->>DB: "Cria Assessment (PENDING_REVIEW) + Questions + Options"

  Coord->>API: "PATCH /api/assessments/:id/status (APPROVED)"
  Coord->>API: "PATCH /api/assessments/:id/status (SENT_TO_SUPPORT)"
  API->>DB: "Atualiza status e reviewedById"

  Apoio->>API: "GET /api/assessments/:id/download"
  API-->>Apoio: "PDF gerado por PDFKit (sem gabarito)"
  Note over Apoio: "Impressão, aplicação presencial e escaneamento da prova"

  Apoio->>API: "POST /api/assessments/:id/submissions (PDF + studentCode)"
  API->>API: "OfficeParser + Tesseract PT-BR (OCR local)"
  API->>API: "segmentAnswersByQuestion distribui texto por questão"
  API->>DB: "Cria Submission (OCR_REVIEW) + Answers (needsHumanReview=true)"

  opt "Sugestão de correção (se AI_PROVIDER=openai)"
    Prof->>API: "POST /api/submissions/:id/ai-suggestions"
    API->>IA: "Envia enunciados, gabarito/rubrica e transcrições (sem PII)"
    IA-->>API: "suggestedScore + feedback + confidence"
    API->>DB: "Salva sugestões (mantém needsHumanReview=true)"
  end

  Prof->>API: "PATCH /api/submissions/:id/review (transcrições + notas validadas)"
  API->>DB: "Atualiza Answers; se todas validadas -> Submission.status=GRADED e totalScore"
  API-->>Prof: "Nota final consolidada"
```

### 4.3 Fluxo de Estados da Digitalização (`SubmissionStatus`)

```mermaid
stateDiagram-v2
  [*] --> OCR_REVIEW: "Upload PDF com texto/OCR extraído"
  [*] --> NEEDS_REVIEW: "Upload PDF sem texto ou falha no OCR"
  NEEDS_REVIEW --> OCR_REVIEW: "Revisão parcial (faltam notas)"
  OCR_REVIEW --> OCR_REVIEW: "Revisão parcial (faltam notas)"
  OCR_REVIEW --> GRADED: "Todas as Answers com awardedScore validado"
  NEEDS_REVIEW --> GRADED: "Todas as Answers com awardedScore validado"
```
*(Nota: os valores `UPLOADED` e `READY_FOR_GRADING` existem no enum do schema para evolução futura, mas atualmente o backend transita diretamente entre `OCR_REVIEW`, `NEEDS_REVIEW` e `GRADED`.)*

---

## 5. Parte Técnica Detalhada

### 5.1 Modelo de Dados (PostgreSQL + Prisma ORM)

```mermaid
erDiagram
  User ||--o{ Content : "professor"
  User ||--o{ Assessment : "professor"
  User ||--o{ Assessment : "reviewedBy"
  User ||--o{ Answer : "reviewedBy"
  User ||--o{ SystemSetting : "updatedBy"
  User ||--o{ RolePermission : "updatedBy"

  Course ||--o{ Period : "has"
  Course ||--o{ Subject : "has"
  Period ||--o{ Subject : "has"

  Subject ||--o{ Content : "has"
  Subject ||--o{ Assessment : "has"
  Content }o--o{ Assessment : "AssessmentSources"

  Assessment ||--o{ Question : "has"
  Question ||--o{ Option : "has"
  Assessment ||--o{ Submission : "has"
  Submission ||--o{ Answer : "has"
  Question ||--o{ Answer : "has"
```

#### Dicionário de Tabelas e Regras de Integridade
- **`User`**: `id (cuid)`, `name`, `email (unique)`, `passwordHash`, `role (enum Role)`, `active (default true)`, `createdAt`.
- **`Course`**: `id`, `name (unique)`.
- **`Period`**: `id`, `label`, `courseId` — `@@unique([label, courseId])`, `ON DELETE CASCADE` de `Course`.
- **`Subject`**: `id`, `name`, `courseId`, `periodId` — `@@unique([name, courseId, periodId])`, `ON DELETE CASCADE` de `Course` e `Period`.
- **`Content`**: `id`, `title`, `description?`, `fileName?`, `filePath?`, `mimeType?`, `extractedText? (TEXT)`, `extractionStatus (NOT_REQUIRED|PENDING|PROCESSED|FAILED)`, `extractionError?`, `extractedAt?`, `subjectId` (`CASCADE`), `professorId` (`RESTRICT`), `createdAt`.
- **`Assessment`**: `id`, `title`, `semester`, `year`, `status (AssessmentStatus)`, `subjectId` (`RESTRICT`), `professorId` (`RESTRICT`), `generationProvider?`, `generationModel?`, `reviewNotes?`, `reviewedAt?`, `reviewedById?` (`SET NULL`), `createdAt`, `updatedAt`. Relação N:N implícita `_AssessmentSources` com `Content`.
- **`Question`**: `id`, `statement`, `type (OBJECTIVE|ESSAY)`, `points (Float)`, `position (Int)`, `answerKey?`, `rubric?`, `assessmentId` (`CASCADE`).
- **`Option`**: `id`, `label?`, `text`, `isCorrect`, `questionId` (`CASCADE`).
- **`Submission`**: `id`, `studentCode`, `studentName?`, `filePath`, `fileName?`, `mimeType?`, `status (SubmissionStatus)`, `totalScore?`, `transcriptionText?`, `processingEngine?`, `processedAt?`, `assessmentId` (`CASCADE`), `createdAt`.
- **`Answer`**: `id`, `questionId` (`CASCADE`), `submissionId` (`CASCADE`), `transcribedText?`, `awardedScore?`, `feedback?`, `needsHumanReview`, `selectedOptionLabel?`, `suggestedScore?`, `confidence?`, `reviewedById?` (`SET NULL`), `reviewedAt?` — `@@unique([questionId, submissionId])`.
- **`SystemSetting`**: singleton `id = "main"`, `institutionName`, `defaultSemester`, `defaultYear`, `localOcrEnabled`, `updatedAt`, `updatedById?` (`SET NULL`).
- **`RolePermission`**: chave composta `@@id([role, permission])`, `enabled`, `updatedAt`, `updatedById?` (`SET NULL`).

#### Histórico das 5 Migrações Incrementais
1. `20261205235242_init` — esquema base (usuários, estrutura acadêmica, materiais, avaliações, questões, alternativas, submissões e respostas).
2. `20261206000000_academic_workflow` — extração de materiais, metadados de geração/revisão, ordenação de questões (`position`), rótulos de alternativas (`label`), transcrição/OCR, sugestões de IA e tabela de junção `_AssessmentSources`.
3. `20261206100000_admin_settings` — tabela `SystemSetting`.
4. `20261206110000_student_role` — adiciona valor `'STUDENT'` ao enum `Role`.
5. `20261206120000_role_permissions` — enum `PermissionKey` (13 chaves) e tabela `RolePermission`.

---

### 5.2 Catálogo Completo das 29 Rotas da API REST

Todas as rotas sob `/api` passam por `helmet()`, `cors({ origin: CLIENT_ORIGIN })`, `express.json({ limit: '2mb' })` e `express-rate-limit` (**120 requisições/minuto por IP**).

| Método | Endpoint | Acesso / Permissão | Função Principal |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Público | Healthcheck (`{ status: 'ok', service: 'PIAA API' }`) |
| `POST` | `/api/auth/login` | Público | Autentica usuário (login ou e-mail) via bcrypt e retorna JWT (8h) + permissões |
| `GET` | `/api/auth/me` | Autenticado | Retorna perfil atualizado, permissões e metadados de impersonation |
| `POST` | `/api/admin/impersonate/:id` | `ADMIN` + flag dev | Emite token de 30min para visualizar o sistema como outro perfil ativo |
| `GET` | `/api/admin/settings` | `ADMIN` | Lê `SystemSetting` e testa saúde da API, PostgreSQL, OCR e IA |
| `PUT` | `/api/admin/settings` | `ADMIN` | Atualiza instituição, semestre, ano e toggle de OCR local |
| `GET` | `/api/admin/permissions` | `ADMIN` | Retorna catálogo de 13 permissões e matriz efetiva dos perfis |
| `PUT` | `/api/admin/permissions` | `ADMIN` | Persiste permissões de `PROFESSOR`, `APOIO` ou `COORDENADOR` com checagem de dependências |
| `GET` | `/api/users` | `ADMIN` | Lista contas ordenadas por ativas e nome |
| `POST` | `/api/users` | `ADMIN` | Cria usuário (senha ≥ 8 caracteres, hash bcrypt 12) |
| `PATCH` | `/api/users/:id` | `ADMIN` | Atualiza dados, senha, perfil ou status ativo (bloqueia auto-desativação/rebaixamento) |
| `DELETE` | `/api/users/:id` | `ADMIN` | Exclui usuário sem vínculos ou desativa conta que possui materiais/avaliações |
| `GET` | `/api/dashboard` | `VIEW_DASHBOARD` | Retorna contadores agregados (`courses`, `subjects`, `contents`, `assessments`, `pending`) |
| `GET` | `/api/courses` | `VIEW_MATERIALS` ou `MANAGE_COURSES` | Lista cursos com períodos e disciplinas |
| `POST` | `/api/courses` | `MANAGE_COURSES` | Cria novo curso (`409` em nome duplicado) |
| `GET` | `/api/subjects` | `VIEW_MATERIALS` ou `MANAGE_COURSES` | Lista disciplinas com curso e período |
| `POST` | `/api/subjects` | `MANAGE_COURSES` | Cria disciplina vinculada a curso e período |
| `GET` | `/api/contents` | `VIEW_MATERIALS` | Lista materiais (filtrado por autoria se `PROFESSOR`; oculta `filePath`) |
| `POST` | `/api/contents` | `MANAGE_MATERIALS` | Cadastra material com upload opcional (PDF/DOCX/PPTX ≤ 15 MB) e extração local |
| `GET` | `/api/contents/:id/file` | `VIEW_MATERIALS` | Serve arquivo original (checa autoria para `PROFESSOR`, contenção de path e `Content-Disposition` UTF-8) |
| `DELETE` | `/api/contents/:id` | `MANAGE_MATERIALS` | Remove material (próprio para `PROFESSOR`) e exclui arquivo do disco |
| `GET` | `/api/assessments` | `VIEW_ASSESSMENTS` | Lista avaliações; oculta `answerKey`, `rubric` e `isCorrect` fora de `ADMIN`/`PROFESSOR` |
| `POST` | `/api/assessments` | `CREATE_ASSESSMENTS` | Cria avaliação multi-questões em `PENDING_REVIEW` vinculando `sourceContents` |
| `POST` | `/api/assessments/import` | `CREATE_ASSESSMENTS` | Extrai e parseia questões de arquivo PDF/DOCX/PPTX sem salvar (limpa upload em `finally`) |
| `POST` | `/api/assessments/generate` | `CREATE_ASSESSMENTS` + `USE_AI` | Gera avaliação via OpenAI Responses API (`503` se `AI_PROVIDER=none`) |
| `PATCH` | `/api/assessments/:id/status` | `REVIEW_ASSESSMENTS` ou `SEND_TO_SUPPORT` | Executa transição válida na máquina de estados da avaliação |
| `GET` | `/api/assessments/:id/download` | `DOWNLOAD_ASSESSMENTS` | Gera e baixa PDF da prova sem gabarito via PDFKit |
| `DELETE` | `/api/assessments/:id` | `ADMIN` | Remove avaliação sem digitalizações (`409` se houver submissões) |
| `POST` | `/api/assessments/:id/submissions` | `UPLOAD_SCANS` | Recebe PDF digitalizado (≤ 20 MB), executa OCR local e segmenta respostas |
| `GET` | `/api/submissions` | `VIEW_SUBMISSIONS` | Lista submissões e respostas (protegendo gabarito fora de `ADMIN`/`PROFESSOR`) |
| `GET` | `/api/submissions/:id/scan` | `VIEW_SUBMISSIONS` | Serve o PDF digitalizado original com checagem de path |
| `POST` | `/api/submissions/:id/ai-suggestions` | `REVIEW_ANSWERS` + `USE_AI` | Solicita sugestões de nota/feedback à OpenAI (sem PII do aluno; `503` se desligado) |
| `PATCH` | `/api/submissions/:id/review` | `REVIEW_ANSWERS` | Salva transcrições e notas validadas; fecha `totalScore` e `GRADED` quando completa |
| `DELETE` | `/api/submissions/:id` | `ADMIN` | Exclui submissão (respostas em cascata) e apaga PDF do disco |
| `GET` | `/api/ai/status` | `USE_AI` | Informa se provedor de IA está configurado e ativo |

*(Total real: **35 handlers** registrados em `server/src/index.ts`, somando saúde, autenticação, admin, CRUD acadêmico, avaliações, submissões e IA.)*

---

### 5.3 Motores e Algoritmos Internos do Back-end

1. **Extração e OCR Local ([documents.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/documents.ts))**:
   - Invoca `OfficeParser.parseOffice(filePath, { includeRawContent: false, extractAttachments: useLocalOcr, ocr: useLocalOcr, allowRemoteAssets: false, ocrConfig })`.
   - Resolve explicitamente caminhos locais de `tesseract.js` (`worker.min.js`), `tesseract.js-core` e `@tesseract.js-data/por` (`langPath`) via `createRequire(import.meta.url)` — garantindo operação 100% offline.
   - Limita o texto extraído a `250.000` caracteres (`MAX_EXTRACTED_CHARACTERS`).
2. **Importador de Avaliações ([assessment-import.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/assessment-import.ts))**:
   - Varre linha a linha identificando:
     - Início de questão: `/^(?:quest(?:ão|ao)\s*)?(\d{1,2})(?:\s*[.)\-:]\s*|\s+|$)(.*)$/i`
     - Alternativas A–D: `/^([A-D])\s*[).:\-]\s*(.*)$/i`
     - Bloco de gabarito: `/^(?:gabarito(?:\s+do\s+professor)?|respostas?|chave\s+de\s+respostas?)\b\s*[:\-]?\s*(.*)$/i` com pares `1-A`, `Questão 2: C`, etc.
   - Classifica automaticamente como `OBJECTIVE` se houver ≥ 2 alternativas preenchidas; caso contrário `ESSAY`. Descarta enunciados com menos de 5 caracteres.
3. **Segmentação Heurística de Respostas ([answer-segmentation.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/answer-segmentation.ts))**:
   - **Caso 1 questão**: atribui todo o texto (removendo enunciado impresso se aparecer no início).
   - **Caso N questões**: busca marcadores em ordem de prioridade:
     1. `Resposta 1:`, `Resposta da questão 1:`
     2. `Questão 1:`, `Q1:` e numeração `1)`, `1.`
   - Utiliza `foldWithOffsets` (normalização Unicode `NFD` sem acentos + mapeamento de índice de volta ao texto original) para:
     - `removePrintedQuestion`: remover o enunciado original caso o aluno tenha respondido na folha impressa da prova.
     - `trimAtNextQuestionPrompt`: cortar o trecho antes do enunciado da questão seguinte caso o marcador intermediário tenha falhado no OCR.
4. **Cliente OpenAI Estruturado ([assessment-generator.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/services/assessment-generator.ts))**:
   - Usa `AbortSignal.timeout(120_000)` e `text.format: { type: 'json_schema', strict: true }`.
   - Valida todo retorno com Zod antes de gravar no banco (`generatedQuestionSchema` e schema de sugestões).

---

### 5.4 Arquitetura do Front-end (React + CSS)

- **Gerenciamento de Estado**: concentrado em [App.tsx](file:///home/gabriel/dev/PBL---PIAA/client/src/App.tsx) via React Hooks (`useState`, `useEffect`, `useMemo`), sem bibliotecas externas de roteamento ou estado (SPA leve de ~222 KB JS / ~34 KB CSS minificados, ~74 KB gzip totais).
- **Detecção Visual de Alternativa no Cliente (`studentMarkedOption`)**: aplica 4 padrões regex em cascata sobre o texto transcrito de questões objetivas (`B) Resposta marcada`, `Resposta marcada: B`, `Alternativa B` / `Marcou a opção B`, ou letra isolada `B)`/`B`) para colorir o cartão de conferência em verde, vermelho ou amarelo em tempo real enquanto o professor edita a transcrição.
- **Camada de Estilização em 3 Camadas**:
  1. [styles.css](file:///home/gabriel/dev/PBL---PIAA/client/src/styles.css) — layout completo (sidebar fixa de 258px com drawer mobile em ≤ 800px, grids responsivos, tabelas, modais, cartões de revisão lado a lado, fontes Google `DM Sans` e `Manrope`).
  2. [theme.css](file:///home/gabriel/dev/PBL---PIAA/client/src/theme.css) — sobrescreve a paleta azul base com a identidade institucional verde-floresta da UNIVC (`#052d08`, `#14531e`, `#397344`, `#9ccba0`) e estiliza o menu de perfil e tabela de usuários.
  3. [login.css](file:///home/gabriel/dev/PBL---PIAA/client/src/login.css) — layout split-screen 56%/44% responsivo (breakpoints 720px e 460px) com suporte a `prefers-reduced-motion: reduce`.

---

## 6. Segurança, Correções Aplicadas e Pontos de Atenção

### 6.1 Correções e Endurecimentos Já Aplicados Nesta Auditoria
1. **Correção de crash no download de materiais (`ERR_INVALID_CHAR`)** em [server/src/index.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/index.ts#L248-L253): nomes de arquivos com acentos ou travessão (`—`) derrubavam o processo Node ao montar `Content-Disposition`. Corrigido com fallback ASCII + RFC 5987 (`filename*=UTF-8''...`).
2. **Correção do `seed:demo` em bancos novos** em [server/prisma/seed-demo.ts](file:///home/gabriel/dev/PBL---PIAA/server/prisma/seed-demo.ts#L51-L67): passou a fazer `upsert` idempotente de `TesteProfessor`, `TesteApoio`, `TesteCoordenador` e `TesteAluno` antes de criar materiais e avaliações.
3. **Hardening de JWT e uploads** em [server/src/index.ts](file:///home/gabriel/dev/PBL---PIAA/server/src/index.ts#L25-L40): removido segredo literal de fallback (falha em produção se ausente; gera segredo efêmero em dev), fixado algoritmo `HS256` em `sign`/`verify` e adicionada contenção de diretório `resolveUploadPath` em todas as leituras e exclusões de arquivo.

### 6.2 Vulnerabilidades e Melhorias Recomendadas Antes de Produção

> [!WARNING]
> O PIAA é um MVP funcional para ambiente controlado/local. Os itens abaixo devem ser endereçados antes de publicação institucional em produção.

| Categoria | Achado Técnico | Impacto / Recomendação |
| --- | --- | --- |
| **Sessão no Front-end** | JWT armazenado em `localStorage` (`piaa_token`) e backup de impersonation em `sessionStorage`. | Vulnerável a roubo de token em caso de XSS. Migrar para cookies `HttpOnly`, `Secure`, `SameSite=Lax` com proteção CSRF. |
| **Revogação de Logout** | `logout()` apenas limpa o `localStorage`; o JWT permanece válido até expirar (8h). | Implementar blocklist de tokens/sessões no banco ou Redis, ou tokens curtos com refresh token rotacionável. |
| **Express 4 + Async** | Vários handlers `async` não têm wrapper `try/catch` nem `express-async-errors`. | Qualquer exceção inesperada (ex.: erro de banco ou Prisma) fora de `try/catch` pode encerrar o processo Node em Express 4. Adotar wrapper async ou Express 5. |
| **Uploads (Multer e Limpeza)** | `multer@1.4.5-lts.2` está depreciado (CVEs corrigidos na v2); validação usa apenas `file.mimetype` (sem magic bytes); se o Zod falhar após o upload em `POST /api/contents` ou `POST /api/assessments/:id/submissions`, o arquivo fica órfão em `server/uploads/`. | Migrar para `multer 2.x`, validar assinatura mágica (magic bytes), adicionar antivírus (ClamAV/CDR) e remover `req.file.path` em caso de erro de validação. |
| **Dependências (`npm audit`)** | 5 vulnerabilidades de severidade alta: `zod` (`3.24.x` → exige major `4.x`) e `prisma` / `@prisma/config` / `deepmerge-ts` / `effect` (ferramenta de CLI/dev → exige Prisma `7.x`). | Planejar atualização major controlada de `zod` e `prisma` com testes de regressão. |
| **Bind de Rede Local** | `client` usa `--host 0.0.0.0` e `docker-compose.yml` expõe `5432:5432` em todas as interfaces. | Restringir PostgreSQL para `127.0.0.1:5432:5432` e usar reverse proxy HTTPS (Nginx/Traefik) em produção. |
| **Lacunas Funcionais** | Sem CRUD visual de Cursos/Períodos/Disciplinas (e sem rota `POST /api/periods`), sem vínculo acadêmico do perfil `STUDENT` às suas submissões, sem trilha de auditoria persistente e sem suíte de testes automatizados (Vitest/Supertest/Playwright). | Priorizar conforme roadmap institucional. |

---

## 7. Operação, Variáveis de Ambiente e Dados Atuais

### 7.1 Variáveis de Ambiente ([server/.env.example](file:///home/gabriel/dev/PBL---PIAA/server/.env.example))

| Variável | Exemplo / Padrão | Descrição |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://piaa:piaa_dev_password@localhost:5432/piaa?schema=public` | String de conexão PostgreSQL do Prisma |
| `JWT_SECRET` | *(chave aleatória ≥ 48 bytes)* | Segredo HMAC-SHA256 dos tokens JWT (obrigatório em produção) |
| `PORT` | `3333` | Porta da API Express (escuta em `127.0.0.1`) |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Origem permitida no CORS |
| `UPLOAD_DIR` | `uploads` | Diretório local de armazenamento de materiais e scans |
| `LOCAL_OCR_ENABLED` | `true` | Valor padrão inicial do OCR local (ajustável depois em `SystemSetting`) |
| `PIAA_ENABLE_ADMIN_IMPERSONATION` | `false` (`true` no `.env` local atual) | Habilita seletor **Testar perfil** (sempre ignorado se `NODE_ENV=production`) |
| `AI_PROVIDER` | `none` | `none` (desligado) ou `openai` |
| `AI_MODEL` | *(vazio)* | Modelo OpenAI (ex.: `gpt-4.1-mini`) quando `AI_PROVIDER=openai` |
| `OPENAI_API_KEY` | *(vazio)* | Chave da OpenAI (mantida apenas no servidor) |

### 7.2 Scripts Disponíveis e Dados Demonstrativos Populados

- **Comandos principais**:
  - `npm run dev` — inicia API (`tsx watch`) + Front-end (`vite`) simultaneamente.
  - `npm run build` — compila cliente (`tsc -b && vite build`) e servidor (`tsc`).
  - `npm --workspace server run prisma:generate` / `prisma:migrate` — gera cliente e aplica migrações.
  - `npm --workspace server run seed` — cria admin (`Teste` / `Teste123`) e estrutura inicial (`Análise e Desenvolvimento de Sistemas` → `1º período` → `Fundamentos de Sistemas`).
  - `npm --workspace server run seed:demo` — cria contas demo (`TesteProfessor`, `TesteApoio`, `TesteCoordenador`, `TesteAluno`), 3 materiais em PDF com texto extraído (`PROCESSED`), 3 avaliações (`PENDING_REVIEW`, `APPROVED`, `SENT_TO_SUPPORT`) e 1 prova digitalizada do aluno fictício `DEMO-ALUNO-001` com OCR e segmentação `2/2`.
- **Arquivo auxiliar de teste**: `output/pdf/piaa-prova-respondida-teste-digitalizacao.pdf` (4,9 KB) — pronto para upload manual na aba **Provas digitalizadas** para testar o fluxo de OCR local ao vivo.

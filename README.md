# PIAA — Plataforma Integrada de Avaliação Acadêmica

MVP inicial de uma plataforma web para apoiar o fluxo de conteúdos, elaboração/revisão de avaliações e recebimento de provas digitalizadas da UNIVC / Vale do Cricaré.

> **Importante:** este repositório é uma base de desenvolvimento. OCR local e revisão docente estão integrados; a separação automática por questão é heurística e depende de numeração/rótulos reconhecíveis no PDF. OCR de manuscrito pode errar. A nota sempre depende de validação docente.

## Stack
- Front-end: React + TypeScript + Vite
- Back-end: Node.js + Express + TypeScript
- Banco: PostgreSQL + Prisma ORM
- Autenticação: JWT + bcrypt
- Upload: Multer (materiais PDF/DOCX/PPTX até 15 MB; provas digitalizadas em PDF até 20 MB)

## Requisitos
- Node.js 22 LTS (`.nvmrc` define `22`; o `officeparser@8.9.0` declara suporte oficial a `>=22.23.4 <23 || >=24.22.1 <25 || >=26.12.1`)
- npm 10 ou superior
- Docker (ou PostgreSQL 16 instalado localmente)

## Como executar

1. Clone o repositório e acesse a pasta do projeto:

```bash
git clone https://github.com/BrunoO-R/PBL---PIAA.git
cd PBL---PIAA
```

2. Instale as dependências na raiz:

```bash
npm install
```

3. Inicie o PostgreSQL:

```bash
docker compose up -d
```

4. Configure o arquivo de variáveis do back-end:

```bash
cp server/.env.example server/.env
```

No Windows PowerShell:

```powershell
Copy-Item server/.env.example server/.env
```

5. Gere o Prisma Client, aplique as migrações existentes e popule os dados iniciais e de demonstração:

```bash
npm --workspace server run prisma:generate
npm --workspace server run prisma:deploy
npm --workspace server run seed
npm --workspace server run seed:demo
```

> Use `npm --workspace server run prisma:migrate` apenas quando estiver criando uma **nova** migração após alterar `server/prisma/schema.prisma`.

6. Na pasta raiz do projeto, inicie API e front-end simultaneamente:

```bash
npm run dev
```

7. Acesse `http://localhost:5173`.

API: `http://localhost:3333/api/health`

## Contas locais de desenvolvimento e demonstração
- `seed` cria a conta administrativa inicial `Teste` (`teste@piaa.local`).
- `seed:demo` cria de forma idempotente as contas de demonstração, materiais sintéticos, avaliações e uma prova digitalizada de teste (`DEMO-ALUNO-001`). Também cadastra três turmas com seis alunos fictícios (dois por turma) e duas disciplinas por turma.
- As credenciais iniciais de desenvolvimento estão definidas em `server/prisma/seed.ts` e `server/prisma/seed-demo.ts` (podendo ser sobrescritas via variáveis `DEMO_*_PASSWORD` no `server/.env`). **Altere todas as senhas e configure um `JWT_SECRET` forte antes de qualquer ambiente compartilhado.**

## Funcionalidades já implementadas
- Login e autenticação JWT.
- Perfis ADMIN, PROFESSOR, APOIO, COORDENADOR e STUDENT. O cadastro de aluno exige matrícula e turma. A consulta de notas permanece restrita até a área acadêmica do aluno ser habilitada.
- Dashboard com indicadores.
- Cadastro de cursos, disciplinas, turmas e alunos pela interface (permissão de estrutura acadêmica).
- Cadastro de materiais e upload de documentos.
- Avaliações com múltiplas questões (objetivas e discursivas), com criação manual, importação de arquivo (PDF/DOCX/PPTX) ou geração assistida por IA.
- Fluxo de status: rascunho, revisão, aprovada, enviada ao apoio e concluída.
- Endpoint de envio de prova digitalizada com identificação informada do estudante.
- Interface responsiva com navegação, materiais, avaliações e painéis.
- Extração local de texto de PDF/DOCX/PPTX e status de processamento visível.
- PDF de avaliação sem gabarito e fluxo de encaminhamento ao apoio.
- OCR local em português, conferência da transcrição e validação docente das notas.
- Pré-preenchimento automático das respostas por questão quando o OCR reconhece marcadores como “Resposta 1:” ou “Questão 1:”; toda resposta permanece pendente de revisão humana.
- A avaliação “AVALIAÇÃO TESTE 03 — Prova respondida de demonstração” e a digitalização do aluno fictício `DEMO-ALUNO-001` são criadas por `seed:demo` para testar upload, OCR e correção.
- Provedor externo configurável, desligado por padrão (`AI_PROVIDER=none`).
- Aba de configurações exclusiva para ADMIN: parâmetros institucionais/semestre, controle do OCR e estado dos serviços.
- Aba de permissões exclusiva para ADMIN: ajuste granular dos perfis Professor, Apoio acadêmico e Coordenador; ADMIN permanece com acesso total e Aluno fica bloqueado até existir uma área acadêmica própria. As permissões são aplicadas no servidor e na navegação.
- Em desenvolvimento local, o administrador pode usar **Testar perfil** para visualizar a interface como outra conta ativa e retornar à sessão original. O modo é opt-in via `PIAA_ENABLE_ADMIN_IMPERSONATION=true`, usa sessão de 30 minutos e é sempre bloqueado com `NODE_ENV=production`.

## Limites atuais
- A geração de perguntas e sugestões de correção têm integração configurável com OpenAI Responses API, mas ficam inativas por padrão. `/api/assessments/generate` e `/api/submissions/:id/ai-suggestions` ficam indisponíveis quando `AI_PROVIDER=none`; para habilitar, configure `AI_PROVIDER=openai`, `AI_MODEL` e `OPENAI_API_KEY` somente no `server/.env`. A geração envia materiais da disciplina; a correção envia respostas transcritas, perguntas e critérios (sem nome/matrícula). Habilite somente após aprovação institucional.
- OCR local tenta preencher a resposta de cada questão quando identifica números/rótulos no texto. Quando não consegue separar, a transcrição geral permanece disponível para o professor. Manuscritos e respostas sem marcação precisam de correção manual; confirme sempre o PDF, a transcrição e as notas.
- CRUD visual de cursos/períodos/disciplinas, cadastro de estudantes/QR Code, auditoria completa, política de retenção e testes automatizados ainda são etapas futuras.
- Dependências entre permissões são verificadas ao salvar (por exemplo, criar avaliações exige consultar avaliações e materiais).
- A migração `20261206000000_academic_workflow` é incremental e preserva os registros existentes.

## Observações de segurança
- Não publique o banco ou a API diretamente na internet sem HTTPS, firewall, backups e gestão de segredos.
- Configure `CLIENT_ORIGIN`, `JWT_SECRET`, `DATABASE_URL` e `UPLOAD_DIR` para o ambiente real.
- Os arquivos enviados devem receber varredura antivírus e controle de acesso antes de uso institucional.
- Não envie provas ou dados pessoais para serviços externos de IA sem aprovação institucional, base legal e contrato apropriado.
- `AI_PROVIDER=none` é o padrão. `LOCAL_OCR_ENABLED=true` mantém OCR no servidor; não requer nem usa chave externa.
- A nota final não deve ser publicada automaticamente a partir de uma decisão de IA.

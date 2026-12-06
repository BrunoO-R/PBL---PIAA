# PIAA — Plataforma Integrada de Avaliação Acadêmica

MVP inicial de uma plataforma web para apoiar o fluxo de conteúdos, elaboração/revisão de avaliações e recebimento de provas digitalizadas da UNIVC / Vale do Cricaré.

> **Importante:** este repositório é uma base de desenvolvimento. OCR local e revisão docente estão integrados; a separação automática por questão é heurística e depende de numeração/rótulos reconhecíveis no PDF. OCR de manuscrito pode errar. A nota sempre depende de validação docente.

## Stack
- Front-end: React + TypeScript + Vite
- Back-end: Node.js + Express + TypeScript
- Banco: PostgreSQL + Prisma ORM
- Autenticação: JWT + bcrypt
- Upload: Multer (PDF/DOCX/PPTX, limite de 15 MB)

## Requisitos
- Node.js 22.23.4 ou superior (requisito do OfficeParser usado na extração local)
- npm 10 ou superior
- Docker Desktop (ou PostgreSQL 16 instalado)

## Como executar

1. Descompacte o projeto e abra a pasta `piaa` no VS Code.
2. Instale as dependências na raiz:

```bash
npm install
```

3. Inicie o PostgreSQL:

```bash
docker compose up -d
```

4. Configure o backend:

```bash
cd server
cp .env.example .env
```

No Windows PowerShell, caso `cp` não funcione:

```powershell
Copy-Item .env.example .env
```

5. Gere o Prisma Client, crie as tabelas e cadastre os dados iniciais:

```bash
npm run prisma:generate
npm run prisma:migrate -- --name academic_workflow
npm run seed
```

6. Em outro terminal, na pasta raiz do projeto, execute:

```bash
npm run dev
```

7. Acesse `http://localhost:5173`.

API: `http://localhost:3333/api/health`

## Acesso inicial de demonstração
- Login: `Teste`
- Senha: `Teste123`

**Troque essa senha e configure um JWT_SECRET forte antes de qualquer uso compartilhado.** O usuário inicial é apenas para desenvolvimento local.

O comando `seed:demo` também cria o acesso de coordenador para testes: login `TesteCoordenador`, senha `TesteCoord123`.

Para inserir materiais e avaliações fictícios de demonstração (a operação não duplica os itens já existentes), execute na raiz:

```powershell
npm --workspace server run seed:demo
```

Os PDFs gerados são identificados como materiais sintéticos de teste e não devem ser usados como conteúdo oficial.

## Funcionalidades já implementadas
- Login e autenticação JWT.
- Perfis ADMIN, PROFESSOR, APOIO, COORDENADOR e STUDENT. O perfil STUDENT tem acesso restrito; consulta de notas depende de vínculo acadêmico futuro.
- Dashboard com indicadores.
- Cadastro de cursos e disciplinas pela API (restrito a ADMIN).
- Cadastro de materiais e upload de documentos.
- Cadastro de avaliação com questão inicial objetiva ou discursiva.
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

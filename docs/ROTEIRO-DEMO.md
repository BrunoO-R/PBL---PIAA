# Roteiro de Apresentação e Demonstração — PIAA (8 a 10 minutos)

Este guia organiza a apresentação prática da **Plataforma Integrada de Avaliação Acadêmica (PIAA)** para uma equipe de até 4 integrantes, cobrindo preparação prévia, divisão de falas, roteiro de cliques tela a tela e respostas técnicas às perguntas mais prováveis da banca/professor.

---

## 1. Checklist de Preparação (10 minutos antes da apresentação)

Execute tudo **antes** de entrar na apresentação para não depender da rede da sala:

1. Subir o banco PostgreSQL local:
   ```bash
   docker compose up -d
   ```
2. Garantir migrações e dados de demonstração populados:
   ```bash
   npm --workspace server run prisma:generate
   npm --workspace server run prisma:deploy
   npm --workspace server run seed
   npm --workspace server run seed:demo
   ```
3. Iniciar API e Front-end:
   ```bash
   npm run dev
   ```
4. Confirmar no navegador:
   - `http://localhost:5173` abre a tela de login institucional UNIVC · PIAA.
   - `http://localhost:3333/api/health` responde `{"status":"ok","service":"PIAA API"}`.
   - No `server/.env`, manter `PIAA_ENABLE_ADMIN_IMPERSONATION=true` e `NODE_ENV=development` para alternar entre perfis com 1 clique durante a demonstração sem digitar senhas na tela projetada.
   - Deixar fácil o arquivo `output/pdf/piaa-prova-respondida-teste-digitalizacao.pdf` (ou `server/uploads/demo-prova-respondida.pdf`) para o upload ao vivo.

---

## 2. Divisão Sugerida para o Grupo (4 Integrantes)

| Integrante | Tempo | Escopo na Apresentação | Arquivos para Estudar Antes |
| --- | --- | --- | --- |
| **Pessoa 1** | ~2 min | Problema, arquitetura geral, autenticação JWT, RBAC dinâmico (13 permissões), configurações e seletor **Testar perfil** | `server/src/config.ts`, `server/src/services/permissions.ts`, `client/src/RolePermissionsPage.tsx`, `client/src/SystemSettingsPage.tsx` |
| **Pessoa 2** | ~2,5 min | Biblioteca de materiais com extração local (`officeparser`) e criação de avaliação (manual, rascunho, importação de arquivo e opção de IA) | `server/src/services/documents.ts`, `server/src/services/assessment-import.ts`, `server/src/services/assessment-generator.ts` |
| **Pessoa 3** | ~2 min | Fluxo de revisão/devolução comentada, aprovação, envio direto ao Apoio pelo Professor e geração de PDF sem gabarito | `server/src/services/assessment-workflow.ts`, `server/src/index.ts` (rotas `/api/assessments*`) |
| **Pessoa 4** | ~2,5 min | Recebimento de prova escaneada pelo Apoio, OCR local em português, nota automática das objetivas e fechamento docente da nota final | `server/src/services/answer-segmentation.ts`, `server/src/services/option-detection.ts`, `client/src/App.tsx` (painel de correção) |

---

## 3. Roteiro Passo a Passo (Tela a Tela)

### Bloco 1 — Login, Governança e Saúde do Sistema (~2 min · Pessoa 1)
1. Mostrar a tela de login institucional UNIVC · PIAA (`http://localhost:5173`) e entrar com a conta administrativa `Teste`.
2. Passar rapidamente pela **Visão geral (Dashboard)**: mostrar os indicadores de cursos, disciplinas, materiais enviados, avaliações e pendências de revisão.
3. Abrir **Configurações**: destacar que PostgreSQL e OCR local aparecem como **Operacional/Ativado**, enquanto a **IA externa nasce desligada (`AI_PROVIDER=none`)** por privacidade/LGPD.
4. Abrir **Permissões**: mostrar a matriz granular de 13 permissões persistida no PostgreSQL (Professor, Apoio acadêmico, Coordenador e isolamento do perfil Aluno), com validação de dependências no servidor.

### Bloco 2 — Materiais e Elaboração de Avaliações (~2,5 min · Pessoa 2)
1. No topo da tela, usar o seletor **Testar perfil** → escolher **Teste Professor**. Destacar o aviso amarelo de sessão temporária controlada.
2. Abrir **Materiais**: clicar em **Ver conteúdo** em um dos materiais demonstrativos para mostrar o texto extraído localmente pelo `officeparser` e clicar em **Abrir arquivo** para exibir o PDF original.
3. Abrir **Avaliações** → clicar em **Nova avaliação**:
   - Mostrar as 3 abas: **Montar manualmente**, **Importar arquivo** (lê PDF/DOCX/PPTX numerado com gabarito) e **Gerar com materiais** (explicando que usa os textos extraídos da disciplina quando o provedor de IA está habilitado).
   - Demonstrar que o professor pode **Salvar rascunho** (`DRAFT`) ou **Enviar para revisão** (`PENDING_REVIEW`).

### Bloco 3 — Revisão, Envio ao Apoio e Prova Imprimível (~2 min · Pessoa 3)
1. Na lista de avaliações, abrir **Ver conteúdo** na `AVALIAÇÃO TESTE 01 — Fundamentos de Sistemas` (`Aguardando revisão`).
2. Mostrar que a regra de **revisão independente (quatro olhos)** impede o autor de auto-aprovar a própria prova. Trocar para **Teste Coordenador** (que agora possui `VIEW_ANSWER_KEY` e vê o gabarito e a rubrica!) e clicar em **Aprovar avaliação**.
3. Em seguida, como **Teste Professor** (ou **Teste Coordenador**), clicar em **Enviar ao apoio** (demonstrando que o Professor possui `SEND_TO_SUPPORT` para encaminhar a prova aprovada).
4. Trocar no **Testar perfil** para **Teste Apoio**:
   - Mostrar que em **Ver conteúdo** o Apoio **não vê o gabarito nem a rubrica** (filtrados no back-end).
   - Clicar em **Baixar PDF** e abrir o PDF gerado pelo `PDFKit`: cabeçalho institucional, alternativas limpas nas objetivas e linhas pautadas nas discursivas, pronto para impressão.

### Bloco 4 — Digitalização, OCR Local e Correção Automática (~2,5 min · Pessoa 4)
1. Ainda como **Teste Apoio**, abrir **Provas digitalizadas**:
   - Selecionar a avaliação enviada ao apoio, informar matrícula `20261001` e nome `Maria Souza (Demo)`, anexar `output/pdf/piaa-prova-respondida-teste-digitalizacao.pdf` e clicar em **Enviar e transcrever localmente**.
   - Destacar que o Tesseract PT-BR roda localmente no servidor, sem enviar dados estudantis para fora, e já separa as respostas por questão.
2. Voltar ao administrador e entrar diretamente como `TesteProfessor` (ou permanecer na visualização explicando que o fechamento real de notas exige login próprio por segurança `SEG-05`, não sessão temporária de admin!):
   - *Dica importante*: faça login real como `TesteProfessor` neste momento para salvar a nota final!
3. Em **Provas digitalizadas**, mostrar o painel lado a lado:
   - Na questão objetiva: destacar o cartão acessível (`✓ Correta — coincide com o gabarito`), o campo **Nota validada já pré-preenchido automaticamente** pela plataforma com o selo `Correção automática — confira` e o botão **Confirmar todas as objetivas detectadas**.
   - Clicar em **Confirmar todas as objetivas detectadas** (1 clique valida todas as objetivas!).
   - Na questão discursiva: conferir a transcrição ao lado da rubrica do professor, atribuir a nota e clicar em **Salvar conferência docente**.
   - Mostrar o selo verde **Corrigida · Nota final: X/Y** calculado pela plataforma.

---

## 4. Respostas Diretas para Perguntas Prováveis da Banca

- **"A plataforma gera a prova sozinha com IA?"**
  > Sim, a integração com a API Responses da OpenAI já está implementada em `assessment-generator.ts` usando *JSON Schema* estrito sobre os textos extraídos dos materiais da disciplina. Por decisão de privacidade e governança institucional, ela vem desligada por padrão (`AI_PROVIDER=none`) até homologação de chave/contrato, e o roadmap já prevê provedor local via Ollama e sorteio determinístico por banco de questões.

- **"Quem corrige a prova: o professor ou a plataforma?"**
  > Nas **objetivas**, a própria plataforma detecta a alternativa no servidor (`option-detection.ts`), compara com o gabarito e já pré-preenche a nota automaticamente — o professor confirma todas com um clique. Nas **discursivas**, o sistema organiza o texto transcrito ao lado da rubrica (e pode sugerir nota via IA quando ativada), mas **nenhuma nota acadêmica é publicada sem validação docente explícita**.

- **"O OCR lê letra cursiva manuscrita e marcações de X no papel?"**
  > Nesta versão MVP, o Tesseract local em português atende muito bem texto impresso/digitado e valida toda a arquitetura ponta a ponta. Para provas manuscritas reais em escala, mapeamos a próxima etapa técnica com **folha de respostas de coordenadas fixas (OCR por zona)**, **cartão-resposta com bolinhas (OMR)** para leitura óptica determinística das objetivas e **QR Code por aluno/página**.

- **"E se der um erro inesperado no meio do uso, o servidor cai?"**
  > Não. Validamos todas as variáveis de ambiente na partida (`config.ts` com Zod) e interceptamos todas as rotas `async` do Express com handler global de erros (`async-errors.ts`), devolvendo JSON padronizado sem derrubar o processo.

- **"Por que o administrador não conseguiu fechar a nota usando o 'Testar perfil'?"**
  > Por segurança e rastreabilidade (`SEG-05`): o modo de visualização temporária existe apenas em `NODE_ENV=development` para inspeção de permissões de tela, e bloqueia explicitamente exclusões e fechamento de notas para impedir alterações acadêmicas em nome de outro docente.

# Arquitetura e fluxo acadêmico PIAA

## Componentes
- `client/`: React + TypeScript + Vite; navegação por painel e chamadas REST.
- `server/`: Node.js + Express + TypeScript; autenticação JWT, regras por perfil, validação Zod, upload e geração de PDF.
- `server/prisma/`: modelo PostgreSQL e migrações incrementais do Prisma.
- `server/src/services/documents.ts`: extração local de PDF/DOCX/PPTX e OCR em português.
- `SystemSetting`: ajustes acadêmicos básicos e chave de ativação do OCR local, editáveis pelo administrador.
- `RolePermission`: matriz configurável de permissões por perfil. O ADMIN tem acesso total fixo; STUDENT permanece sem permissões internas. A API valida as permissões em cada operação.
- Perfis suportados: ADMIN, PROFESSOR, APOIO, COORDENADOR e STUDENT. STUDENT tem portal separado e não acessa dados da equipe.

## Fluxo coberto
1. Professor cadastra material associado à disciplina. Texto é extraído localmente e o estado da extração fica visível.
2. Professor cadastra questões objetivas/discursivas e a avaliação guarda os materiais extraídos da mesma disciplina como fontes.
3. Avaliação segue para revisão. Após aprovação, o apoio a recebe e baixa o PDF sem gabarito.
4. Apoio envia um PDF identificado por matrícula/código. O OCR local registra a transcrição geral e tenta distribuir respostas usando marcadores de questão reconhecidos; todas ficam marcadas para conferência humana.
5. Professor confere/transcreve cada resposta. Quando o provedor está ativado, pode solicitar notas sugeridas, feedback e confiança; precisa revisar e salvar a nota final manualmente. A nota total só é fechada quando todas as respostas recebem nota revisada por pessoa.

## IA e privacidade
- `AI_PROVIDER=none` por padrão; não há envio externo de materiais ou provas.
- `LOCAL_OCR_ENABLED=true` usa Tesseract.js e o pacote local de idioma português. Nenhum ativo remoto é permitido pelo extrator.
- A extração de PDF com texto selecionável é útil para materiais. O OCR local realiza segmentação heurística das respostas por questão quando identifica marcadores como `Resposta 1:`, `Questão 1:` ou numeração no início das linhas, e pré-calcula automaticamente a pontuação sugerida das questões objetivas no servidor; entretanto, caligrafia manuscrita ou folhas sem marcação podem falhar ou misturar páginas, mantendo a transcrição geral disponível para conferência docente.
- A geração e as sugestões de correção integram a API Responses da OpenAI quando `AI_PROVIDER=openai`, `OPENAI_API_KEY` e `AI_MODEL` são configurados. Sem essa configuração, os recursos ficam indisponíveis; criação manual e revisão local permanecem disponíveis.
- O endpoint de sugestões envia ao provedor somente as perguntas, critérios/gabarito e transcrições por questão, sem nome ou matrícula do aluno. É necessária uma ação explícita do professor para pedir sugestões.
- A chave de IA, se um provedor vier a ser aprovado/configurado, deve ficar somente no `server/.env`; o cliente nunca deve recebê-la. Antes de habilitar envio de dados estudantis, a instituição deve aprovar o serviço e as regras de privacidade.
- OCR e correção nunca publicam nota automaticamente. Validação humana é necessária.

## Rotas relevantes
- Autenticação: `POST /api/auth/login`, `GET /api/auth/me`.
- Usuários: `GET/POST/PATCH/DELETE /api/users` (ADMIN). Exclusão de conta com materiais/avaliações associados vira desativação para preservar os registros.
- Configurações: `GET/PUT /api/admin/settings` (somente ADMIN); chaves e segredos da IA ficam fora do banco e da interface.
- Permissões: `GET/PUT /api/admin/permissions` (somente ADMIN); grava regras por perfil e rejeita combinações sem as permissões necessárias.
- Materiais: `GET/POST /api/contents`.
- Avaliações: `GET/POST /api/assessments`, `POST /api/assessments/generate`, `PATCH /api/assessments/:id/status`, `GET /api/assessments/:id/download`.
- Digitalizações: `POST /api/assessments/:id/submissions`, `GET /api/submissions`, `GET /api/submissions/:id/scan`, `POST /api/submissions/:id/ai-suggestions`, `PATCH /api/submissions/:id/review`.
- Gestão: cursos, disciplinas, usuários e dashboard conforme permissões por perfil.

## Limites e próximos requisitos
- Geração assistida por IA e sugestão de nota discursiva dependem de provedor configurado (`AI_PROVIDER=openai`). O reconhecimento de letra cursiva manuscrita e leitura óptica por áreas fixas/OMR estão previstos como próximas etapas evolutivas.
- Cursos/períodos/disciplinas precisam ser cadastrados antes de materiais e avaliações.
- Antes de uso institucional: autenticação institucional/SSO, auditoria detalhada, política de retenção, antivírus para uploads, backup, HTTPS, testes de segurança e revisão da política de dados.

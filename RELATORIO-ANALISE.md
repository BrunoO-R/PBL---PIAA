# Relatório de análise técnica — PIAA

Data: 05/12/2026 (atualizado após teste local)

## Atualização: fluxo acadêmico e validação

Esta etapa amplia e atualiza os resultados anteriores. O estado atual foi conferido após as alterações abaixo; as observações antigas em “Itens que ficaram sem validação” registram a rodada anterior e já foram parcialmente resolvidas.

### Problemas adicionais encontrados e correções

1. **Materiais sem extração útil para apoiar avaliações.** Adicionei extração local de texto de PDF, DOCX e PPTX; o estado e erro de extração ficam registrados.
2. **Provas não chegavam ao apoio em formato imprimível.** Adicionei geração de PDF sem gabarito e controle de acesso por etapa de aprovação.
3. **Digitalização não tinha fluxo utilizável de ponta a ponta.** Adicionei envio de PDF, OCR local em português, conferência da transcrição e edição das respostas por questão.
4. **Correção não exigia revisão de uma pessoa.** Respostas aguardam revisão; a nota total só é finalizada quando todas têm nota conferida. Sugestões de IA nunca substituem a nota docente.
5. **Geração de avaliação dependia só de cadastro manual.** Adicionei integração opcional e estruturada com OpenAI Responses para gerar questões a partir de materiais da disciplina. O provedor está `none` por padrão; nenhum envio externo foi ativado.
6. **Schema do banco não guardava origem e processamento.** Adicionei campos de extração, fontes das avaliações, metadados de geração, revisão e sugestões. A migração `20261206000000_academic_workflow` é incremental e foi aplicada sem resetar o banco.
7. **Requisito do extrator era mais recente que a documentação.** Atualizei Node mínimo documentado para 22.23.4.

### Verificações desta etapa

- `npm run build`: **passou** para React/Vite e Express/TypeScript.
- `npm ls --workspaces --depth=0`: **passou**, todas as dependências diretas dos workspaces estão resolvidas.
- `prisma validate`: **passou**; schema reconhecido como válido.
- `prisma generate`: **passou** após nova tentativa com permissão para concluir a substituição do engine no Windows.
- `prisma migrate deploy`: **passou**; migração acadêmica aplicada ao PostgreSQL existente.
- `prisma migrate status`: **passou**; banco reportado atualizado.
- PostgreSQL `piaa-postgres`: **ativo** no Docker Desktop.
- HTTP `/api/health`: **200**; login de demonstração, dashboard e listagem autenticada também responderam.
- PDF de avaliação existente: **200 application/pdf**, 1.527 bytes.
- Geração sem provedor: **503 controlado**, com `AI_PROVIDER=none`; nenhum documento foi enviado à IA.
- Extração de texto em PDF sintético local: **passou**.
- Não havia digitalizações para uma rodada completa de envio/OCR/revisão no banco atual; OCR de manuscrita real não foi validado.

## Atualização: configurações do administrador

- Incluí aba administrativa para editar nome institucional, semestre/ano padrão e ativação do OCR local; a tela mostra estado da API, PostgreSQL, OCR e integração de IA.
- Acesso protegido por perfil ADMIN nas rotas `GET/PUT /api/admin/settings`.
- Chaves não são armazenadas no banco nem retornadas à interface; ativação da IA continua exclusivamente por `server/.env`.
- Migração adicional `20261206100000_admin_settings` cria apenas a tabela de ajustes e mantém os dados existentes.
- `prisma validate`, geração do Prisma Client, `prisma migrate deploy/status` e build completo: **passaram**.
- Teste HTTP da aba: leitura confirmou PostgreSQL conectado e IA desligada; gravação dos valores atuais passou.

## Atualização: contas de teste e perfil de aluno

- Adicionado o perfil `STUDENT` ao schema e ao seletor de perfis, com migração incremental `20261206110000_student_role`.
- Perfil do aluno foi isolado das rotas de dashboard, disciplinas, materiais, avaliações, submissões, IA e configurações. O portal informa que notas/provas ainda não estão vinculadas a cadastro acadêmico.
- A autenticação agora consulta estado ativo e perfil atual no banco, para que exclusões/desativações tenham efeito imediato sobre tokens existentes.
- Criados `TesteProfessor`, `TesteApoio` e `TesteAluno`, com senha temporária individual entregue ao solicitante.
- Removido o usuário de apoio `teste2@piaa.local`; não tinha materiais ou avaliações associados. O login antigo retorna 401.
- Verificação de login/perfis: professor e apoio entram e consultam rotas de equipe; aluno entra, mas recebe 403 nas rotas internas; conclusão passou.

## Atualização: dados de demonstração

- Criados três materiais em PDF sintéticos para Fundamentos de Sistemas, ciclo de desenvolvimento e requisitos/modelagem; todos foram extraídos localmente e estão com estado `PROCESSED`.
- Criadas duas avaliações de duas questões cada (objetiva e discursiva): uma `PENDING_REVIEW` e outra `APPROVED`.
- Avaliações vinculadas aos três materiais e ao curso/1º período/disciplinas já cadastrados. A avaliação aprovada foi baixada pelo endpoint com resposta `200 application/pdf`.
- `seed:demo` é idempotente: segunda execução criou 0 materiais e 0 avaliações adicionais.
- Build completo após os dados de demonstração: **passou**.

### Limites ainda existentes

- OCR produz texto geral; não separa automaticamente texto manuscrito por questão. O professor precisa revisar e distribuir a transcrição por resposta.
- Geração e sugestão de correção externas só funcionam quando a instituição habilitar conscientemente `AI_PROVIDER=openai`, `AI_MODEL` e `OPENAI_API_KEY` no `server/.env`. Nenhuma chamada de IA foi feita nesta validação.
- Sem chave/modelo configurados, a sugestão de correção permanece desativada e a correção é manual.
- Os cinco alertas de alta severidade reportados na instalação anterior continuam sem auditoria detalhada, pois o acesso ao registro npm falhou naquela execução.
- A instância que já ocupava a porta 3333 permaneceu ativa; não foi encerrada para evitar interromper o uso do projeto.

## Escopo

Revisão do código entregue em `client/` e `server/`, manifests/lockfile, geração e validação do Prisma Client, compilação e comandos de inicialização. O diretório não contém metadados Git, nem um arquivo `.env` local.

## Problemas encontrados e correções

1. **Tipos incompatíveis no backend.** O serviço executa Express 4, mas `@types/express` estava na versão principal 5. Isso produzia erros de compilação em `req.params`. Alinhei a dependência de desenvolvimento com Express 4 e atualizei o lockfile.
2. **Tipos incompatíveis nos middlewares.** `@types/multer` traz tipos Express 5 transitivos, incompatíveis com os tipos Express 4 usados pelo aplicativo. Adicionei conversões explícitas nos middlewares do rate limit e do upload; o comportamento em execução permanece sendo o middleware original.
3. **Tipos do Vite ausentes.** O cliente usava `import.meta.env.VITE_API_URL` sem declarar os tipos do Vite. Adicionei `client/src/vite-env.d.ts`, eliminando a falha do `tsc`.
4. **Falha de conexão entre frontend e API no Windows.** O cliente usava URL absoluta em `localhost:3333`, sem proxy de desenvolvimento. Configurei o cliente para usar `/api` com proxy do Vite e fixei a escuta local da API em IPv4 (`127.0.0.1`), compatível com o destino do proxy.
5. **Resposta vazia no login e instância duplicada.** O formulário tentava converter qualquer resposta diretamente com `response.json()`, causando `Unexpected end of JSON input` para respostas vazias. Agora trata corpos vazios/não JSON e o endpoint de login responde com erro JSON claro se o banco falhar. Ao reiniciar durante o diagnóstico, foi detectada disputa na porta 3333 (`EADDRINUSE`); encerrei o processo iniciado nesta sessão para liberar as portas.

## Verificações executadas

- `npm ls --workspaces --depth=0`: dependências diretas dos dois workspaces resolvidas.
- `npm run build`: **passou** para React/TypeScript/Vite e Node/TypeScript.
- `npm --workspace server run prisma:generate`: **passou**, Prisma Client 6.19.3 gerado.
- `prisma validate`: **passou** com `DATABASE_URL` de desenvolvimento fornecida no processo. Isso valida o schema, não conecta ao banco.
- `npm run dev:server`: **iniciou** e anunciou a API em `http://localhost:3333`.
- `npm run dev:client`: **iniciou** e anunciou o Vite em `http://localhost:5173`.
- Docker Desktop: PostgreSQL `piaa-postgres` confirmado **ativo** na porta 5432.
- Migração `20261205235242_init`: **criada e aplicada** ao banco local vazio; Prisma Client regenerado.
- `npm --workspace server run seed`: **passou**; administrador e dados iniciais inseridos.
- `npm run dev`: frontend e backend **iniciados juntos**; API escuta em IPv4 local e Vite faz proxy de `/api`.
- Build depois dessas alterações: **passou** para frontend e backend.

## Itens que ficaram sem validação de ponta a ponta

- A chamada HTTP local de teste ainda foi bloqueada/expirou neste ambiente de execução. Portanto, embora banco, migração, seed e os processos estejam ativos, a resposta de `/api/health`, o login via navegador e as rotas autenticadas não puderam ser confirmados por uma chamada HTTP automatizada.
- O `npm audit` não pôde consultar o registro npm por falha de DNS. Uma execução da instalação reportou cinco alertas de alta severidade; a tentativa de auditoria posterior não conseguiu buscar os detalhes, então não é possível atribuí-los com segurança nem afirmar que foram resolvidos.
- Não há suíte de testes automatizados no projeto.

## Revisão funcional e segurança

- O login aceita e-mail ou nome de usuário, compara hash bcrypt e emite JWT com validade de 8 horas. O seed local foi atualizado para `Teste` / `Teste123`.
- As rotas protegidas exigem JWT e aplicam perfis em operações sensíveis. Esse fluxo foi revisado no código, mas depende de PostgreSQL para teste funcional.
- `JWT_SECRET` tem valor de desenvolvimento padrão quando não configurado. O README já orienta trocar a chave para uso real; ainda falta impedir explicitamente a inicialização em produção sem segredo configurado.
- A interface declara as áreas de provas digitalizadas e gestão de usuários como módulos em desenvolvimento. Mantive essas funcionalidades e seus avisos; não há telas CRUD de usuários nem OCR/transcrição/correção conectados, como a documentação já informa.

## Conclusão

Os erros de compilação e geração do Prisma foram corrigidos; o PostgreSQL local está ativo, as tabelas foram criadas e o seed foi aplicado. O proxy e o endereço IPv4 foram ajustados para resolver a falha de conexão. O usuário administrador é `Teste` / `Teste123`; o build completo passou após as mudanças. Durante uma reinicialização foi detectada uma instância concorrente na porta 3333; encerrei os processos iniciados nesta sessão para liberar as portas. Inicie apenas uma instância com `npm run dev`. A auditoria de vulnerabilidades ainda precisa ser repetida com acesso ao registro npm.

## Permissões configuráveis por perfil (05/12/2026)

- Foi criada a aba **Permissões**, disponível somente ao administrador, com controles para Professor, Apoio acadêmico e Coordenador. As alterações são salvas no PostgreSQL e retornam no login e em `GET /api/auth/me`.
- O ADMIN mantém acesso total fixo. O perfil Aluno permanece bloqueado para áreas internas, evitando conceder acesso a materiais e avaliações da equipe antes de existir um portal acadêmico próprio.
- As rotas da API aplicam a matriz em cada requisição, além de ocultar áreas e ações na interface. Inclui consulta e gestão de materiais/cursos, avaliações, envio ao apoio, PDFs, digitalizações, revisão de respostas e recursos de IA.
- A API recusa combinações dependentes incompletas, como criar avaliação sem acesso a avaliações e materiais. A migração `20261206120000_role_permissions` adiciona a tabela de permissões ao Prisma/PostgreSQL.
- Verificações desta alteração: build frontend/backend **passou**; `prisma validate` **passou**; login `Teste` retornou o papel ADMIN; leitura da matriz confirmou 13 permissões e os quatro perfis exibidos. Teste temporário retirou consulta de avaliações do Apoio e recebeu **403**, rejeitou uma combinação inválida com **400** e restaurou as permissões originais.
- Limitação da verificação atual: `prisma migrate status` não conseguiu consultar o mecanismo do PostgreSQL neste ambiente; a API autenticada respondeu durante o teste de permissões. Não foi executada uma suíte automatizada, pois o projeto não possui uma.

## Prévia de avaliações e materiais

- A lista de avaliações agora oferece **Ver conteúdo**, abrindo enunciados, alternativas, pontuação e critérios de correção; o gabarito aparece apenas para ADMIN e PROFESSOR. A prévia de uma avaliação pendente também oferece aprovação.
- A biblioteca de materiais agora permite ver descrição e texto extraído, além de abrir o arquivo original quando existe. O acesso ao arquivo verifica autenticação, permissão e autoria para o perfil Professor; o caminho interno do arquivo não é devolvido na listagem.
- Verificação: `npm run build` **passou**. A API local retornou 3 avaliações e 3 materiais; a conta ADMIN recebeu questões com gabarito, Apoio recebeu gabarito oculto, e a listagem de materiais indicou texto extraído e arquivo original disponível.

## Remoção de avaliações e materiais

- A interface oferece **Remover** nas avaliações para ADMIN e nos materiais para ADMIN ou professor responsável, com confirmação antes de apagar.
- A API restringe a remoção de avaliações ao administrador e bloqueia a exclusão quando há digitalizações vinculadas, preservando provas e notas. Remover material exige `MANAGE_MATERIALS`; professor só remove material próprio. O arquivo enviado também é apagado. Materiais associados a avaliações podem ser removidos sem apagar as avaliações.
- Verificação: build completo **passou**. Criei avaliação e material temporários e confirmei que ambos foram removidos pela API; o teste limpou os registros temporários.

## Remoção de provas digitalizadas

- A aba de provas digitalizadas agora oferece **Remover** somente para ADMIN, com confirmação que informa que PDF, transcrição, respostas e notas serão apagados. A avaliação vinculada é preservada.
- A API remove a linha de digitalização (com respostas relacionadas por cascata) e o arquivo PDF local. Os demais perfis recebem acesso negado.
- Verificação ponta a ponta: criei avaliação e digitalização temporárias, enviei um PDF de demonstração, removi a digitalização pela API e confirmei que o PDF foi apagado e a avaliação continuou disponível. Os registros temporários foram limpos.

## Visualização temporária por perfil

- ADMIN tem o seletor **Testar perfil** no cabeçalho para abrir uma conta ativa como Professor, Apoio, Coordenador ou Aluno sem digitar a senha. Um aviso fixo mostra o perfil ativo e permite voltar à sessão administrativa original.
- A sessão temporária dura 30 minutos, usa as permissões efetivas do usuário escolhido e não pode acessar funções administrativas. A API só oferece a alternância quando `PIAA_ENABLE_ADMIN_IMPERSONATION=true`; a opção é ignorada em produção. No `.env` local atual foi habilitada; o `.env.example` deixa desligada por padrão.
- A API autentica cada chamada com o papel real do perfil selecionado e encerra a sessão de visualização se a conta administradora original for desativada.
- Verificação: build completo **passou**. Testei API Admin → Professor; consultas permitidas ao Professor funcionaram, `/api/users` retornou **403**, e o token original de Admin permaneceu válido para retornar à sessão.

## Conta de demonstração do Coordenador

- `seed:demo` cria a conta ativa `TesteCoordenador` com papel COORDENADOR e permissões padrão do perfil. Ela aparece automaticamente no seletor de troca de perfil do Administrador.
- Verificação: login direto retornou COORDENADOR; as rotas acadêmicas de avaliações e digitalizações funcionaram; gerenciamento de usuários retornou **403**. A alternância do Administrador para Coordenador foi confirmada e o build completo passou.

## Transcrição automática e avaliação simulada

- O upload da prova agora tenta segmentar o texto do OCR por questão quando identifica marcadores como “Resposta 1:”, “Questão 1:” ou números no início das linhas. As respostas reconhecidas já aparecem nos campos individuais; todas continuam exigindo conferência do professor. Se o OCR não separar as respostas, a transcrição geral permanece disponível.
- `seed:demo` agora cria uma terceira avaliação encaminhada ao Apoio e uma prova respondida por um aluno fictício (`DEMO-ALUNO-001`) em PDF. É uma amostra digitada para demonstrar o fluxo; não comprova precisão em caligrafia real.
- Verificação: build completo **passou**. A seed inseriu a avaliação e a submissão; a consulta retornou duas questões e texto OCR. Também enviei o PDF de exemplo pela rota real de digitalização: HTTP **201**, texto reconhecido e **2/2** respostas preenchidas automaticamente; a submissão temporária do teste foi removida.

## Exibição da nota após correção

- O cabeçalho da digitalização agora mostra a nota final quando o status é `GRADED`, e a mensagem após salvar informa o total obtido e o máximo possível.
- A faixa de sugestão de IA só aparece quando existe uma nota sugerida; registros nulos não são exibidos como uma sugestão vazia.
- Verificação: build completo **passou**. A submissão demonstrativa está `GRADED` com **4/10**, e as duas questões não têm sugestões de IA, que agora ficam ocultas.

## Editor de avaliações com múltiplas questões

- O formulário manual permite adicionar e remover questões, escolher objetiva/discursiva e editar pontuação, alternativas/gabarito ou critérios de correção. Todas as questões são enviadas juntas para revisão.
- A opção “Gerar com materiais” explica que usa o texto extraído de documentos da disciplina para criar um rascunho, que precisa ser revisado pelo professor. O botão fica desativado enquanto a IA estiver desligada (`AI_PROVIDER=none`), sem envio externo.
- Verificação: build completo **passou**. Uma avaliação temporária com uma questão objetiva e uma discursiva foi aceita pela API com as duas questões; o registro foi removido após o teste.

## Importar arquivo na criação de avaliação

- O editor ganhou a aba “Importar arquivo” para ler PDF, DOCX ou PPTX e preencher as questões no formulário. Questões numeradas e alternativas A–D são reconhecidas; o gabarito também é importado quando indicado. O professor pode revisar e editar tudo antes de encaminhar para aprovação.
- O arquivo enviado é usado apenas para leitura e removido após a extração. Nenhuma avaliação é salva automaticamente durante a importação.
- Verificação: build completo **passou**. Importei pela API o PDF de demonstração existente: foram reconhecidas duas questões, incluindo o gabarito B da objetiva e a discursiva.

## Visibilidade compartilhada de avaliações para Professores

- Professores com a permissão `VIEW_ASSESSMENTS` agora consultam avaliações criadas por Coordenadores e Administradores, além das próprias. A permissão `REVIEW_ASSESSMENTS` controla a revisão e aprovação; a permissão de download continua controlando a prova em PDF.
- Verificação: build completo **passou**. Usei a visualização temporária como `Teste Professor` e confirmei que a avaliação `5285294981` apareceu com status `SENT_TO_SUPPORT` e suas 10 questões.

## Correção docente das provas digitalizadas

- O Professor com `VIEW_SUBMISSIONS` agora vê as digitalizações ligadas às avaliações compartilhadas, consegue abrir o PDF e, com `REVIEW_ANSWERS`, revisar a transcrição e validar as notas. A mesma permissão controla o acesso às rotas de revisão; as permissões de IA continuam separadas.
- Verificação: build completo **passou**. Como `Teste Professor`, confirmei que a digitalização OCR da avaliação `5285294981` aparece com **10 respostas** e que o PDF abre com HTTP **200**. Nenhuma nota foi alterada durante a verificação.

## Questões e respostas organizadas na conferência

- Cada resposta agora é apresentada em dois painéis: questão e alternativas (com gabarito para o Professor) de um lado; transcrição editável da resposta do aluno e nota validada do outro. Para discursivas, o painel da questão mostra o enunciado e o da resposta mostra o texto reconhecido/editável.
- A alternativa identificada no OCR agora aparece na caixa da direita (“Resposta escrita do aluno”) com a letra em destaque grande e negrito: verde quando coincide com o gabarito e vermelho quando diverge. Se não der para identificar com segurança, aparece um aviso amarelo para conferir o PDF. A caixa das questões do professor permanece sem alteração.
- A transcrição geral do OCR permanece identificada como texto de referência; em telas estreitas, os painéis ficam empilhados.
- Verificação: build completo **passou**. A API entregue ao perfil Professor contém as quatro alternativas, o gabarito e as **10 respostas** da prova demonstrativa. A detecção local reconheceu as cinco marcações do OCR de demonstração (A, B, C, B e D).

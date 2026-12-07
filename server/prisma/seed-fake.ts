/**
 * Popula o banco com dados FICTÍCIOS e realistas para demonstração.
 * Nomes, e-mails e matrículas são inventados.
 *
 * Uso:   ALLOW_FAKE_DATA=true FAKE_PASSWORD='...' npm --workspace server run seed:fake
 * O usuário gestor (gestor@gmail.com, perfil COORDENADOR) recebe materiais, avaliações,
 * revisões de avaliações, correções e alterações de nota vinculadas a ele.
 */
import 'dotenv/config';
import { createWriteStream, mkdirSync } from 'node:fs';
import path from 'node:path';
import { once } from 'node:events';
import PDFDocument from 'pdfkit';
import bcrypt from 'bcryptjs';
import {
  PrismaClient, Role, AssessmentStatus, QuestionType, SubmissionStatus, ContentExtractionStatus,
} from '@prisma/client';
import { validatePassword } from '../src/services/password-policy.js';

const prisma = new PrismaClient();
const uploadDir = path.resolve(process.env.UPLOAD_DIR || 'uploads');
mkdirSync(uploadDir, { recursive: true });

// PRNG determinístico para resultados reproduzíveis
let seed = 20261207;
const rand = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
const daysAgo = (days: number, hour = 10) => { const d = new Date(); d.setDate(d.getDate() - days); d.setHours(hour, Math.floor(rand() * 60), 0, 0); return d; };
const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');

// ───────────────────────── Estrutura acadêmica ─────────────────────────
type Bank = { objective: { statement: string; options: string[]; correct: number }[]; essay: { statement: string; answerKey: string; rubric: string; answers: [string, string, string] } };
type SubjectDef = { name: string; material: { title: string; description: string; paragraphs: string[] }; bank?: Bank };
type CourseDef = { name: string; short: string; periods: Record<string, SubjectDef[]> };

const COURSES: CourseDef[] = [
  { name: 'Análise e Desenvolvimento de Sistemas', short: 'ADS', periods: {
    '1º período': [
      { name: 'Algoritmos e Lógica de Programação', material: { title: 'Estruturas de decisão e repetição', description: 'Condicionais, laços e rastreamento de algoritmos.', paragraphs: ['Estruturas de decisão permitem que um algoritmo escolha caminhos diferentes conforme uma condição lógica. O comando se-senão avalia uma expressão booleana e executa apenas um dos blocos.', 'Estruturas de repetição executam um bloco enquanto uma condição for verdadeira (enquanto) ou por um número definido de vezes (para). É essencial garantir que a condição de parada seja alcançada para evitar laços infinitos.'] },
        bank: { objective: [
          { statement: 'Qual estrutura é mais adequada quando se conhece previamente o número de repetições?', options: ['Laço "para"', 'Estrutura "se-senão"', 'Laço "enquanto" sem contador', 'Comando "escolha-caso"'], correct: 0 },
          { statement: 'Considere: x = 3; enquanto x > 0 faça x = x - 1. Quantas vezes o bloco é executado?', options: ['2', '3', '4', 'Infinitas'], correct: 1 },
          { statement: 'Em uma expressão lógica, "A E B" é verdadeira quando:', options: ['A ou B é verdadeira', 'Apenas A é verdadeira', 'A e B são verdadeiras', 'A e B são falsas'], correct: 2 },
        ], essay: { statement: 'Explique o que é um laço infinito e como evitá-lo, com um exemplo.', answerKey: 'Laço cuja condição de parada nunca é atingida; evita-se atualizando a variável de controle dentro do laço.', rubric: 'Definição (40%), forma de evitar (40%), exemplo coerente (20%).',
          answers: ['Laço infinito acontece quando a condição de parada nunca fica falsa. Por exemplo, enquanto i < 10 sem incrementar i. Para evitar, atualizo a variável de controle dentro do laço, como i = i + 1.', 'É quando o programa fica repetindo para sempre. Tem que colocar uma condição certa pra parar.', 'É um laço que repete muitas vezes.'] } } },
      { name: 'Fundamentos de Sistemas de Informação', material: { title: 'Componentes de um sistema de informação', description: 'Pessoas, processos, dados e tecnologia.', paragraphs: ['Um sistema de informação combina pessoas, procedimentos, dados, hardware, software e redes para coletar, processar, armazenar e distribuir informação.', 'Sistemas transacionais registram as operações do dia a dia, enquanto sistemas de apoio à decisão consolidam dados para orientar escolhas gerenciais.'] },
        bank: { objective: [
          { statement: 'Qual tipo de sistema registra operações rotineiras como vendas e pagamentos?', options: ['Sistema de apoio à decisão', 'Sistema de processamento de transações', 'Sistema especialista', 'Sistema de informação executiva'], correct: 1 },
          { statement: 'Dados processados e contextualizados para tomada de decisão são chamados de:', options: ['Ruído', 'Informação', 'Hardware', 'Protocolo'], correct: 1 },
          { statement: 'O feedback em um sistema serve para:', options: ['Aumentar o custo do sistema', 'Eliminar as entradas', 'Comparar resultados com objetivos e ajustar o processo', 'Substituir o processamento'], correct: 2 },
        ], essay: { statement: 'Diferencie dado, informação e conhecimento, com exemplos de uma loja de varejo.', answerKey: 'Dado é o fato bruto; informação é o dado organizado com contexto; conhecimento é a informação aplicada à decisão.', rubric: 'Três conceitos corretos (60%), exemplos contextualizados (40%).',
          answers: ['Dado é o registro bruto, como "15 unidades vendidas". Informação é o dado organizado: "as vendas do produto X caíram 20% em outubro". Conhecimento é usar isso para decidir, como fazer uma promoção antes do Natal.', 'Dado é um número, informação é quando a gente entende o número. Conhecimento é saber das coisas da loja.', 'Dado e informação são a mesma coisa, conhecimento é estudar.'] } } },
      { name: 'Matemática Discreta', material: { title: 'Conjuntos e lógica proposicional', description: 'Operações com conjuntos e tabelas-verdade.', paragraphs: ['Um conjunto é uma coleção de elementos distintos. As operações básicas são união, interseção, diferença e complemento.', 'Na lógica proposicional, proposições são combinadas por conectivos e analisadas por meio de tabelas-verdade.'] } },
    ],
    '3º período': [
      { name: 'Banco de Dados', material: { title: 'Modelagem relacional e normalização', description: 'Chaves, relacionamentos e formas normais.', paragraphs: ['No modelo relacional, os dados são organizados em tabelas compostas por linhas e colunas. A chave primária identifica cada registro de forma única e a chave estrangeira cria relacionamentos entre tabelas.', 'A normalização reduz redundâncias. A primeira forma normal exige valores atômicos; a segunda elimina dependências parciais; a terceira elimina dependências transitivas.'] },
        bank: { objective: [
          { statement: 'Qual comando SQL é usado para consultar dados de uma tabela?', options: ['INSERT', 'SELECT', 'UPDATE', 'DROP'], correct: 1 },
          { statement: 'A chave estrangeira tem a função de:', options: ['Criptografar a tabela', 'Garantir integridade referencial entre tabelas', 'Ordenar os registros', 'Criar índices automaticamente'], correct: 1 },
          { statement: 'Uma tabela está na 1ª Forma Normal quando:', options: ['Não possui chave primária', 'Todos os atributos são atômicos', 'Não há dependência transitiva', 'Tem no máximo três colunas'], correct: 1 },
        ], essay: { statement: 'Explique o que é normalização e por que ela é importante no projeto de um banco de dados.', answerKey: 'Processo de organizar tabelas para reduzir redundância e anomalias de inserção, atualização e exclusão.', rubric: 'Definição (40%), anomalias evitadas (40%), exemplo (20%).',
          answers: ['Normalização é organizar as tabelas em formas normais para eliminar redundâncias. Evita anomalias de atualização, como alterar o endereço do cliente em vários pedidos. Por exemplo, separar Cliente e Pedido em tabelas ligadas por chave estrangeira.', 'É deixar o banco organizado separando as tabelas para não repetir dados.', 'Normalização é deixar o banco normal e mais rápido.'] } } },
      { name: 'Engenharia de Software', material: { title: 'Processos ágeis e Scrum', description: 'Papéis, eventos e artefatos do Scrum.', paragraphs: ['O Scrum organiza o trabalho em sprints de duração fixa. Os papéis são Product Owner, Scrum Master e Desenvolvedores.', 'Os principais artefatos são o Product Backlog, o Sprint Backlog e o Incremento. A Daily, a Review e a Retrospectiva promovem inspeção e adaptação contínuas.'] },
        bank: { objective: [
          { statement: 'Quem é responsável por priorizar o Product Backlog no Scrum?', options: ['Scrum Master', 'Product Owner', 'Gerente de projetos', 'Cliente final'], correct: 1 },
          { statement: 'Qual evento do Scrum tem como foco a melhoria do processo da equipe?', options: ['Sprint Review', 'Daily Scrum', 'Sprint Retrospective', 'Sprint Planning'], correct: 2 },
          { statement: 'Um requisito não funcional descreve:', options: ['Uma funcionalidade de cadastro', 'Uma qualidade ou restrição do sistema', 'Um caso de uso', 'Um ator do sistema'], correct: 1 },
        ], essay: { statement: 'Compare o modelo cascata com o desenvolvimento iterativo, citando uma vantagem de cada.', answerKey: 'Cascata é sequencial, com fases bem definidas; iterativo entrega incrementos e incorpora feedback cedo.', rubric: 'Descrição dos dois modelos (60%), vantagens coerentes (40%).',
          answers: ['No cascata as fases são sequenciais e só se avança após concluir a anterior; a vantagem é a documentação e o planejamento claros. No iterativo há entregas incrementais com feedback do cliente, o que reduz riscos e permite ajustar prioridades.', 'O cascata faz tudo em ordem e o iterativo faz em partes. O iterativo é melhor porque o cliente vê antes.', 'Cascata é um modelo antigo e o iterativo é o Scrum.'] } } },
      { name: 'Redes de Computadores', material: { title: 'Modelo TCP/IP', description: 'Camadas e principais protocolos.', paragraphs: ['O modelo TCP/IP é dividido nas camadas de aplicação, transporte, internet e acesso à rede.', 'O TCP oferece entrega confiável e ordenada, enquanto o UDP prioriza baixa latência sem garantia de entrega.'] } },
    ],
  } },
  { name: 'Administração', short: 'ADM', periods: {
    '1º período': [
      { name: 'Teoria Geral da Administração', material: { title: 'Escolas clássicas da Administração', description: 'Taylor, Fayol e a abordagem clássica.', paragraphs: ['Frederick Taylor propôs a Administração Científica, com foco na racionalização do trabalho operário e no estudo de tempos e movimentos.', 'Henri Fayol, na Teoria Clássica, destacou a estrutura da organização e definiu as funções administrativas: prever, organizar, comandar, coordenar e controlar.'] },
        bank: { objective: [
          { statement: 'A Administração Científica tem como principal representante:', options: ['Henri Fayol', 'Frederick Taylor', 'Max Weber', 'Elton Mayo'], correct: 1 },
          { statement: 'O processo administrativo moderno é composto por:', options: ['Planejar, organizar, dirigir e controlar', 'Comprar, vender, lucrar e investir', 'Contratar, treinar, avaliar e demitir', 'Produzir, estocar, distribuir e vender'], correct: 0 },
          { statement: 'A Experiência de Hawthorne deu origem à:', options: ['Teoria da Burocracia', 'Teoria das Relações Humanas', 'Teoria Clássica', 'Teoria dos Sistemas'], correct: 1 },
        ], essay: { statement: 'Explique a principal diferença entre a abordagem de Taylor e a de Fayol.', answerKey: 'Taylor enfatiza as tarefas no nível operacional; Fayol enfatiza a estrutura e as funções administrativas da organização como um todo.', rubric: 'Ênfase de cada autor (70%), clareza (30%).',
          answers: ['Taylor tinha ênfase nas tarefas, buscando eficiência no chão de fábrica com estudo de tempos e movimentos. Fayol tinha ênfase na estrutura, olhando a empresa de cima para baixo e definindo as funções administrativas.', 'Taylor focava no trabalho do operário e Fayol na empresa toda.', 'Os dois queriam aumentar o lucro da empresa.'] } } },
      { name: 'Contabilidade Básica', material: { title: 'Patrimônio e equação contábil', description: 'Ativo, passivo e patrimônio líquido.', paragraphs: ['O patrimônio é o conjunto de bens, direitos e obrigações de uma entidade.', 'A equação fundamental da contabilidade é Ativo = Passivo + Patrimônio Líquido.'] } },
      { name: 'Comunicação Empresarial', material: { title: 'Comunicação nas organizações', description: 'Comunicação formal, informal e ruídos.', paragraphs: ['A comunicação organizacional pode ser formal, seguindo canais oficiais, ou informal, ocorrendo nas relações espontâneas.', 'Ruídos são interferências que distorcem a mensagem entre emissor e receptor.'] } },
    ],
    '3º período': [
      { name: 'Gestão de Pessoas', material: { title: 'Recrutamento, seleção e desenvolvimento', description: 'Subsistemas de gestão de pessoas.', paragraphs: ['O recrutamento atrai candidatos, podendo ser interno ou externo. A seleção escolhe, entre eles, os mais adequados ao cargo.', 'Treinamento e desenvolvimento ampliam competências e preparam colaboradores para novos desafios.'] },
        bank: { objective: [
          { statement: 'O recrutamento interno tem como vantagem:', options: ['Trazer novas ideias de fora', 'Valorizar e motivar os colaboradores atuais', 'Eliminar a necessidade de treinamento', 'Reduzir a zero o custo com salários'], correct: 1 },
          { statement: 'A avaliação 360 graus considera a opinião de:', options: ['Apenas o gestor direto', 'Apenas o próprio colaborador', 'Gestores, pares, subordinados e o próprio avaliado', 'Somente clientes externos'], correct: 2 },
          { statement: 'Turnover é o indicador que mede:', options: ['A rotatividade de pessoal', 'O lucro por funcionário', 'As horas extras', 'O índice de acidentes'], correct: 0 },
        ], essay: { statement: 'Por que o treinamento de colaboradores deve ser visto como investimento e não como custo?', answerKey: 'Porque gera ganhos de produtividade, qualidade, retenção e adaptação a mudanças, com retorno mensurável.', rubric: 'Argumentação (60%), exemplos de retorno (40%).',
          answers: ['Porque o treinamento aumenta a produtividade, reduz erros e o retrabalho e melhora a retenção de talentos. Uma equipe treinada atende melhor o cliente, e esse retorno pode ser medido em indicadores.', 'Porque o funcionário aprende mais e trabalha melhor, dando mais resultado.', 'Porque a empresa paga e depois ganha.'] } } },
      { name: 'Marketing', material: { title: 'Composto de marketing (4Ps)', description: 'Produto, preço, praça e promoção.', paragraphs: ['O composto de marketing reúne as decisões sobre produto, preço, praça e promoção.', 'A segmentação de mercado divide consumidores em grupos com necessidades semelhantes.'] } },
      { name: 'Matemática Financeira', material: { title: 'Juros simples e compostos', description: 'Capitalização e valor do dinheiro no tempo.', paragraphs: ['Nos juros simples, os juros incidem apenas sobre o capital inicial. Nos juros compostos, incidem sobre o montante acumulado.', 'O montante a juros compostos é dado por M = C × (1 + i)^n.'] },
        bank: { objective: [
          { statement: 'Um capital de R$ 1.000,00 aplicado a juros simples de 2% a.m. por 5 meses rende:', options: ['R$ 50,00', 'R$ 100,00', 'R$ 104,08', 'R$ 200,00'], correct: 1 },
          { statement: 'Nos juros compostos, os juros de cada período incidem sobre:', options: ['O capital inicial apenas', 'O montante do período anterior', 'A taxa nominal', 'O valor da parcela'], correct: 1 },
          { statement: 'A fórmula do montante a juros compostos é:', options: ['M = C + i·n', 'M = C·(1 + i·n)', 'M = C·(1 + i)^n', 'M = C / (1 + i)'], correct: 2 },
        ], essay: { statement: 'Explique, com um exemplo numérico, a diferença entre juros simples e compostos.', answerKey: 'Simples: juros sobre o capital; compostos: juros sobre juros. Ex.: R$ 1.000 a 10% por 2 meses: 1.200 (simples) e 1.210 (compostos).', rubric: 'Conceito (50%), exemplo correto (50%).',
          answers: ['Nos simples os juros são sempre sobre o capital inicial; nos compostos, sobre o montante. R$ 1.000 a 10% ao mês por 2 meses: simples = R$ 1.200, compostos = R$ 1.210.', 'Juros compostos são juros sobre juros, por isso rendem mais que os simples.', 'Os compostos têm uma taxa maior.'] } } },
    ],
  } },
  { name: 'Enfermagem', short: 'ENF', periods: {
    '1º período': [
      { name: 'Anatomia Humana', material: { title: 'Sistema cardiovascular', description: 'Coração, vasos e circulação.', paragraphs: ['O coração possui quatro câmaras: dois átrios e dois ventrículos. O lado direito recebe sangue venoso e o envia aos pulmões; o lado esquerdo bombeia sangue arterial para o corpo.', 'Artérias levam o sangue a partir do coração, veias o trazem de volta e os capilares realizam as trocas com os tecidos.'] },
        bank: { objective: [
          { statement: 'Qual câmara cardíaca bombeia sangue para a circulação sistêmica?', options: ['Átrio direito', 'Ventrículo direito', 'Átrio esquerdo', 'Ventrículo esquerdo'], correct: 3 },
          { statement: 'As trocas gasosas entre sangue e tecidos ocorrem principalmente nos:', options: ['Capilares', 'Átrios', 'Grandes artérias', 'Valvas cardíacas'], correct: 0 },
          { statement: 'A valva localizada entre o átrio esquerdo e o ventrículo esquerdo é a:', options: ['Tricúspide', 'Pulmonar', 'Mitral (bicúspide)', 'Aórtica'], correct: 2 },
        ], essay: { statement: 'Descreva o trajeto da pequena circulação (circulação pulmonar).', answerKey: 'Ventrículo direito → tronco pulmonar → pulmões (hematose) → veias pulmonares → átrio esquerdo.', rubric: 'Sequência correta (70%), menção à hematose (30%).',
          answers: ['O sangue venoso sai do ventrículo direito pelo tronco pulmonar e chega aos pulmões, onde ocorre a hematose. O sangue oxigenado retorna pelas veias pulmonares ao átrio esquerdo.', 'O sangue vai do coração para o pulmão, pega oxigênio e volta para o coração.', 'É a circulação que leva sangue para o corpo todo.'] } } },
      { name: 'Fundamentos de Enfermagem', material: { title: 'Sinais vitais', description: 'Aferição e valores de referência.', paragraphs: ['Os sinais vitais incluem temperatura, pulso, frequência respiratória, pressão arterial e, frequentemente, dor e saturação de oxigênio.', 'A aferição correta exige técnica adequada, ambiente tranquilo e registro imediato no prontuário.'] } },
      { name: 'Saúde Coletiva', material: { title: 'Princípios do SUS', description: 'Universalidade, integralidade e equidade.', paragraphs: ['O Sistema Único de Saúde é orientado pelos princípios de universalidade, integralidade e equidade.', 'A Atenção Primária é a porta de entrada preferencial e coordena o cuidado na rede.'] } },
    ],
    '3º período': [
      { name: 'Farmacologia', material: { title: 'Farmacocinética', description: 'Absorção, distribuição, metabolismo e excreção.', paragraphs: ['A farmacocinética estuda o caminho do fármaco no organismo: absorção, distribuição, metabolização e excreção.', 'A via de administração influencia a velocidade de início de ação e a biodisponibilidade do medicamento.'] },
        bank: { objective: [
          { statement: 'Qual via de administração apresenta biodisponibilidade de 100%?', options: ['Oral', 'Intravenosa', 'Sublingual', 'Retal'], correct: 1 },
          { statement: 'O principal órgão responsável pela metabolização de fármacos é o:', options: ['Rim', 'Pulmão', 'Fígado', 'Baço'], correct: 2 },
          { statement: 'A meia-vida de um fármaco corresponde ao tempo para:', options: ['Início da ação', 'Reduzir pela metade sua concentração plasmática', 'Excreção total', 'Atingir o efeito máximo'], correct: 1 },
        ], essay: { statement: 'Cite os "certos" da administração de medicamentos e explique a importância de dois deles.', answerKey: 'Paciente, medicamento, dose, via, hora, registro, entre outros; previnem erros e eventos adversos.', rubric: 'Citação dos certos (40%), explicação de dois (60%).',
          answers: ['Paciente certo, medicamento certo, dose certa, via certa, hora certa e registro certo. O paciente certo evita trocas, conferindo nome e pulseira; a dose certa evita subdosagem ou intoxicação.', 'Paciente certo, remédio certo e hora certa. Servem para não errar a medicação.', 'Tem que dar o remédio certo para o paciente.'] } } },
      { name: 'Semiologia', material: { title: 'Exame físico', description: 'Inspeção, palpação, percussão e ausculta.', paragraphs: ['O exame físico utiliza quatro técnicas propedêuticas: inspeção, palpação, percussão e ausculta.', 'No exame do abdome, a ausculta é realizada antes da palpação para não alterar os ruídos hidroaéreos.'] } },
      { name: 'Microbiologia', material: { title: 'Bactérias e controle microbiano', description: 'Morfologia bacteriana e biossegurança.', paragraphs: ['As bactérias são classificadas por morfologia em cocos, bacilos e espirilos, e pela coloração de Gram em Gram-positivas e Gram-negativas.', 'Esterilização elimina todas as formas de vida microbiana; desinfecção reduz microrganismos patogênicos em superfícies.'] },
        bank: { objective: [
          { statement: 'A coloração de Gram diferencia bactérias principalmente pela:', options: ['Forma', 'Parede celular', 'Presença de núcleo', 'Mobilidade'], correct: 1 },
          { statement: 'O processo que elimina todas as formas microbianas, inclusive esporos, é a:', options: ['Antissepsia', 'Desinfecção', 'Esterilização', 'Limpeza'], correct: 2 },
          { statement: 'Bactérias em forma esférica são chamadas de:', options: ['Bacilos', 'Cocos', 'Espirilos', 'Vibriões'], correct: 1 },
        ], essay: { statement: 'Explique a importância da higienização das mãos no controle de infecções hospitalares.', answerKey: 'Principal medida de prevenção da transmissão cruzada de microrganismos entre pacientes e profissionais.', rubric: 'Justificativa (60%), momentos ou técnica (40%).',
          answers: ['A higienização das mãos é a medida mais simples e eficaz para impedir a transmissão cruzada. Deve ser feita nos cinco momentos: antes e depois do contato com o paciente, antes de procedimento asséptico, após risco de exposição a fluidos e após tocar o ambiente.', 'Porque as mãos levam bactérias de um paciente para outro.', 'Para ficar com as mãos limpas.'] } } },
    ],
  } },
  { name: 'Pedagogia', short: 'PED', periods: {
    '1º período': [
      { name: 'Psicologia da Educação', material: { title: 'Piaget e Vygotsky', description: 'Teorias do desenvolvimento e da aprendizagem.', paragraphs: ['Jean Piaget descreveu o desenvolvimento cognitivo em estágios: sensório-motor, pré-operatório, operatório concreto e operatório formal.', 'Lev Vygotsky destacou o papel da interação social e propôs a Zona de Desenvolvimento Proximal, distância entre o que a criança faz sozinha e o que faz com ajuda.'] },
        bank: { objective: [
          { statement: 'O conceito de Zona de Desenvolvimento Proximal foi proposto por:', options: ['Jean Piaget', 'Lev Vygotsky', 'Henri Wallon', 'B. F. Skinner'], correct: 1 },
          { statement: 'Segundo Piaget, o estágio em que surge o pensamento abstrato é o:', options: ['Sensório-motor', 'Pré-operatório', 'Operatório concreto', 'Operatório formal'], correct: 3 },
          { statement: 'Para o behaviorismo, a aprendizagem ocorre principalmente por:', options: ['Reforço e condicionamento', 'Interação social', 'Maturação biológica', 'Insight'], correct: 0 },
        ], essay: { statement: 'Explique a Zona de Desenvolvimento Proximal e sua implicação para a prática docente.', answerKey: 'Distância entre o desenvolvimento real e o potencial; o professor deve mediar atividades nessa zona.', rubric: 'Conceito (50%), implicação pedagógica (50%).',
          answers: ['É a distância entre o que o aluno já faz sozinho (nível real) e o que consegue fazer com a ajuda de alguém mais experiente (nível potencial). O professor deve atuar como mediador, propondo desafios nessa zona.', 'É o que o aluno consegue fazer com ajuda do professor.', 'É uma fase do desenvolvimento da criança.'] } } },
      { name: 'História da Educação', material: { title: 'Educação no Brasil Colônia', description: 'Jesuítas e as reformas pombalinas.', paragraphs: ['Os jesuítas conduziram a educação no Brasil por cerca de dois séculos, com o Ratio Studiorum.', 'Em 1759, as reformas pombalinas expulsaram os jesuítas e instituíram as aulas régias.'] } },
      { name: 'Didática', material: { title: 'Planejamento de ensino', description: 'Objetivos, conteúdos, métodos e avaliação.', paragraphs: ['O plano de aula organiza objetivos, conteúdos, procedimentos, recursos e formas de avaliação.', 'Objetivos bem formulados descrevem o que o estudante deverá ser capaz de fazer ao final da aula.'] } },
    ],
    '3º período': [
      { name: 'Alfabetização e Letramento', material: { title: 'Psicogênese da língua escrita', description: 'Hipóteses de escrita segundo Emilia Ferreiro.', paragraphs: ['Emilia Ferreiro e Ana Teberosky descreveram as hipóteses pré-silábica, silábica, silábico-alfabética e alfabética.', 'Alfabetizar é ensinar o sistema de escrita; letrar é inserir o estudante nas práticas sociais de leitura e escrita.'] } },
      { name: 'Educação Inclusiva', material: { title: 'Fundamentos da educação inclusiva', description: 'Legislação e atendimento educacional especializado.', paragraphs: ['A Lei Brasileira de Inclusão (Lei 13.146/2015) assegura o direito à educação inclusiva em todos os níveis.', 'O Atendimento Educacional Especializado complementa a formação do estudante e não substitui a classe comum.'] },
        bank: { objective: [
          { statement: 'A Lei Brasileira de Inclusão da Pessoa com Deficiência é a:', options: ['Lei 9.394/1996', 'Lei 13.146/2015', 'Lei 8.069/1990', 'Lei 10.639/2003'], correct: 1 },
          { statement: 'O Atendimento Educacional Especializado (AEE) deve ser oferecido:', options: ['Em substituição à classe comum', 'De forma complementar ou suplementar à classe comum', 'Apenas em escolas especiais', 'Somente no ensino superior'], correct: 1 },
          { statement: 'O Desenho Universal para a Aprendizagem propõe:', options: ['Um único método para todos', 'Múltiplas formas de representação, ação e engajamento', 'Turmas separadas por deficiência', 'Avaliações exclusivamente escritas'], correct: 1 },
        ], essay: { statement: 'Diferencie integração escolar e inclusão escolar.', answerKey: 'Na integração o aluno se adapta à escola; na inclusão a escola se transforma para atender a todos.', rubric: 'Diferença central (70%), exemplo (30%).',
          answers: ['Na integração, o estudante precisa se adaptar à escola como ela é. Na inclusão, a escola reorganiza currículo, espaços e práticas para atender a diversidade, como oferecer material em braile e intérprete de Libras.', 'Na inclusão a escola se adapta ao aluno, na integração não.', 'Integração e inclusão são colocar o aluno na escola.'] } } },
      { name: 'Avaliação da Aprendizagem', material: { title: 'Avaliação diagnóstica, formativa e somativa', description: 'Funções da avaliação.', paragraphs: ['A avaliação diagnóstica identifica conhecimentos prévios; a formativa acompanha o processo; a somativa verifica resultados ao final.', 'Feedback descritivo e frequente torna a avaliação formativa mais eficaz.'] } },
    ],
  } },
];

// ───────────────────────── Pessoas fictícias ─────────────────────────
const FIRST = ['Ana Clara', 'Bruno', 'Camila', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Henrique', 'Isabela', 'João Pedro', 'Larissa', 'Lucas', 'Mariana', 'Matheus', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sabrina', 'Thiago', 'Vitória', 'Yuri', 'Beatriz', 'Caio', 'Letícia', 'Gustavo', 'Júlia', 'Leonardo', 'Manuela', 'Pedro Henrique', 'Rebeca', 'Samuel', 'Tainá', 'Vinícius', 'Alice', 'Arthur', 'Lívia', 'Heitor', 'Giovanna', 'Davi'];
const LAST = ['Almeida', 'Barbosa', 'Cardoso', 'Duarte', 'Ferreira', 'Gomes', 'Lacerda', 'Machado', 'Nascimento', 'Oliveira', 'Pereira', 'Queiroz', 'Rocha', 'Santana', 'Toledo', 'Vasconcelos', 'Zanetti', 'Monteiro', 'Brandão', 'Fontes', 'Guimarães', 'Pimentel', 'Moreira', 'Siqueira', 'Coelho', 'Rangel', 'Bezerra', 'Furtado'];

const GESTOR = { name: 'Marcos Vinícius Albuquerque', email: 'gestor@gmail.com', role: Role.COORDENADOR };
const STAFF = [
  { name: 'Helena Bastos Coutinho', role: Role.COORDENADOR, key: 'helena' },
  { name: 'Ricardo Menezes Faria', role: Role.PROFESSOR, key: 'ricardo' },
  { name: 'Juliana Pacheco Lins', role: Role.PROFESSOR, key: 'juliana' },
  { name: 'Sérgio Antunes Barros', role: Role.PROFESSOR, key: 'sergio' },
  { name: 'Patrícia Nogueira Campos', role: Role.PROFESSOR, key: 'patricia' },
  { name: 'Fábio Cardoso Rezende', role: Role.PROFESSOR, key: 'fabio' },
  { name: 'Luciana Teixeira Prado', role: Role.PROFESSOR, key: 'luciana' },
  { name: 'Cláudia Ramos Freitas', role: Role.APOIO, key: 'claudia' },
  { name: 'Wellington Dias Sobral', role: Role.APOIO, key: 'wellington' },
] as const;

// Quem leciona/é autor de material em cada disciplina
const TEACHER: Record<string, string> = {
  'Algoritmos e Lógica de Programação': 'ricardo', 'Fundamentos de Sistemas de Informação': 'juliana', 'Matemática Discreta': 'ricardo',
  'Banco de Dados': 'gestor', 'Engenharia de Software': 'juliana', 'Redes de Computadores': 'ricardo',
  'Teoria Geral da Administração': 'sergio', 'Contabilidade Básica': 'fabio', 'Comunicação Empresarial': 'sergio',
  'Gestão de Pessoas': 'gestor', 'Marketing': 'sergio', 'Matemática Financeira': 'fabio',
  'Anatomia Humana': 'patricia', 'Fundamentos de Enfermagem': 'patricia', 'Saúde Coletiva': 'gestor',
  'Farmacologia': 'patricia', 'Semiologia': 'patricia', 'Microbiologia': 'fabio',
  'Psicologia da Educação': 'luciana', 'História da Educação': 'luciana', 'Didática': 'luciana',
  'Alfabetização e Letramento': 'luciana', 'Educação Inclusiva': 'gestor', 'Avaliação da Aprendizagem': 'gestor',
};
// Status de cada avaliação e quem revisou
const ASSESSMENT_PLAN: Record<string, { status: AssessmentStatus; reviewer?: string; notes?: string; daysAgo: number }> = {
  'Banco de Dados': { status: AssessmentStatus.COMPLETED, reviewer: 'helena', daysAgo: 70 },
  'Engenharia de Software': { status: AssessmentStatus.COMPLETED, reviewer: 'gestor', daysAgo: 64 },
  'Teoria Geral da Administração': { status: AssessmentStatus.COMPLETED, reviewer: 'gestor', daysAgo: 58 },
  'Anatomia Humana': { status: AssessmentStatus.COMPLETED, reviewer: 'gestor', daysAgo: 52 },
  'Algoritmos e Lógica de Programação': { status: AssessmentStatus.SENT_TO_SUPPORT, reviewer: 'gestor', daysAgo: 30 },
  'Gestão de Pessoas': { status: AssessmentStatus.SENT_TO_SUPPORT, reviewer: 'helena', daysAgo: 26 },
  'Farmacologia': { status: AssessmentStatus.SENT_TO_SUPPORT, reviewer: 'helena', daysAgo: 22 },
  'Matemática Financeira': { status: AssessmentStatus.APPROVED, reviewer: 'gestor', notes: 'Aprovada. Conferi os cálculos das alternativas.', daysAgo: 12 },
  'Psicologia da Educação': { status: AssessmentStatus.APPROVED, reviewer: 'gestor', notes: 'Questões alinhadas ao plano de ensino.', daysAgo: 9 },
  'Fundamentos de Sistemas de Informação': { status: AssessmentStatus.PENDING_REVIEW, daysAgo: 5 },
  'Educação Inclusiva': { status: AssessmentStatus.PENDING_REVIEW, daysAgo: 3 },
  'Microbiologia': { status: AssessmentStatus.DRAFT, reviewer: 'gestor', notes: 'Devolvida: incluir uma questão sobre EPIs e revisar a pontuação da discursiva.', daysAgo: 6 },
};
const GRADE_REASONS = [
  'Revisão solicitada pelo aluno: resposta contempla parcialmente o critério da rubrica.',
  'Ajuste após conferência da transcrição; o OCR omitiu parte da resposta.',
  'Correção de lançamento: nota digitada incorretamente na primeira conferência.',
  'Recurso deferido pela coordenação após análise da folha original.',
];

async function writePdf(fileName: string, heading: string, title: string, lines: string[], footer: string) {
  const doc = new PDFDocument({ margin: 55 });
  const output = createWriteStream(path.join(uploadDir, fileName));
  doc.pipe(output);
  doc.fontSize(16).fillColor('#173d63').text(heading).moveDown(.4);
  doc.fontSize(13).fillColor('#263b50').text(title).moveDown();
  doc.fontSize(11).fillColor('#303b46');
  for (const line of lines) doc.text(line, { align: 'justify', lineGap: 4 }).moveDown();
  doc.moveDown().fontSize(8).fillColor('#8b4d35').text(footer);
  doc.end();
  await once(output, 'finish');
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_FAKE_DATA !== 'true') {
    throw new Error('Em produção, defina ALLOW_FAKE_DATA=true para confirmar a carga de dados fictícios.');
  }
  if (await prisma.user.findUnique({ where: { email: GESTOR.email } })) {
    throw new Error(`Dados fictícios já carregados (${GESTOR.email} existe). Nada foi alterado.`);
  }
  const password = process.env.FAKE_PASSWORD || '';
  const policy = validatePassword(password);
  if (!policy.ok) throw new Error(`FAKE_PASSWORD inválida: ${policy.message}`);
  const passwordHash = await bcrypt.hash(password, 12);

  // Equipe
  const people: Record<string, { id: string; name: string }> = {};
  people.gestor = await prisma.user.create({ data: { ...GESTOR, passwordHash, createdAt: daysAgo(120) } });
  for (const s of STAFF) {
    people[s.key] = await prisma.user.create({ data: { name: s.name, email: `${slug(s.name.split(' ')[0])}.${slug(s.name.split(' ').at(-1)!)}@piaa.local`, role: s.role, passwordHash, createdAt: daysAgo(110 - STAFF.indexOf(s)) } });
  }

  // Estrutura, materiais, turmas e alunos
  const usedNames = new Set<string>();
  let studentSeq = 0, materialCount = 0;
  const classesBySubject = new Map<string, { classId: string; students: { name: string; matriculation: string }[] }>();
  const subjectIds = new Map<string, string>();

  for (const course of COURSES) {
    const c = await prisma.course.upsert({ where: { name: course.name }, update: {}, create: { name: course.name } });
    for (const [label, subjects] of Object.entries(course.periods)) {
      const period = await prisma.period.upsert({ where: { label_courseId: { label, courseId: c.id } }, update: {}, create: { label, courseId: c.id } });
      const year = label.startsWith('1') ? 2026 : 2025;
      const klass = await prisma.academicClass.create({ data: { name: `${course.short} ${label.slice(0, 2)} Noturno`, courseId: c.id, periodId: period.id, createdAt: daysAgo(100) } });

      const students: { name: string; matriculation: string }[] = [];
      const size = 6 + Math.floor(rand() * 4);
      for (let i = 0; i < size; i++) {
        let name = '';
        do { name = `${pick(FIRST)} ${pick(LAST)} ${pick(LAST)}`; } while (usedNames.has(name) || name.split(' ').at(-1) === name.split(' ').at(-2));
        usedNames.add(name);
        const matriculation = `${year}${String(++studentSeq).padStart(5, '0')}`;
        const parts = name.split(' ');
        await prisma.user.create({ data: { name, email: `${slug(parts[0])}.${slug(parts.at(-1)!)}.${matriculation.slice(-3)}@aluno.piaa.local`, role: Role.STUDENT, matriculation, classId: klass.id, passwordHash, createdAt: daysAgo(95) } });
        students.push({ name, matriculation });
      }

      for (const s of subjects) {
        const discipline = await prisma.discipline.upsert({ where: { name: s.name }, update: {}, create: { name: s.name } });
        const subject = await prisma.subject.upsert({ where: { disciplineId_courseId_periodId: { disciplineId: discipline.id, courseId: c.id, periodId: period.id } }, update: {}, create: { name: discipline.name, disciplineId: discipline.id, courseId: c.id, periodId: period.id } });
        subjectIds.set(s.name, subject.id);
        await prisma.classSubject.create({ data: { classId: klass.id, subjectId: subject.id } });
        classesBySubject.set(s.name, { classId: klass.id, students });
        const fileName = `fake-material-${slug(s.name)}.pdf`;
        await writePdf(fileName, `${course.name} · ${s.name}`, s.material.title, s.material.paragraphs, 'Material fictício gerado para demonstração do PIAA.');
        await prisma.content.create({ data: {
          title: s.material.title, description: s.material.description, fileName: `${slug(s.material.title).replace(/\./g, '-')}.pdf`, filePath: fileName, mimeType: 'application/pdf',
          extractedText: s.material.paragraphs.join('\n\n'), extractionStatus: ContentExtractionStatus.PROCESSED, extractedAt: daysAgo(80 - materialCount),
          subjectId: subject.id, professorId: people[TEACHER[s.name]].id, createdAt: daysAgo(80 - materialCount),
        } });
        materialCount++;
      }
    }
  }

  // Avaliações, digitalizações e correções
  let assessmentCount = 0, submissionCount = 0, answerCount = 0, gradeChangeCount = 0;
  for (const course of COURSES) for (const subjects of Object.values(course.periods)) for (const s of subjects) {
    if (!s.bank) continue;
    const plan = ASSESSMENT_PLAN[s.name];
    const authorKey = TEACHER[s.name];
    const author = people[authorKey];
    const klass = classesBySubject.get(s.name)!;
    const created = daysAgo(plan.daysAgo);
    const sources = await prisma.content.findMany({ where: { subjectId: subjectIds.get(s.name)! }, select: { id: true } });
    const assessment = await prisma.assessment.create({
      data: {
        title: `${s.name} — Avaliação Bimestral`, semester: '2026/2', year: 2026, status: plan.status,
        subjectId: subjectIds.get(s.name)!, classId: klass.classId, professorId: author.id, createdAt: created,
        reviewNotes: plan.notes ?? (plan.reviewer ? 'Aprovada sem ressalvas.' : null),
        reviewedAt: plan.reviewer ? daysAgo(plan.daysAgo - 2) : null,
        reviewedById: plan.reviewer ? people[plan.reviewer].id : null,
        sourceContents: { connect: sources },
        questions: { create: [
          ...s.bank.objective.map((q, position) => ({
            statement: q.statement, type: QuestionType.OBJECTIVE, points: 2, position,
            answerKey: String.fromCharCode(65 + q.correct),
            options: { create: q.options.map((text, i) => ({ label: String.fromCharCode(65 + i), text, isCorrect: i === q.correct })) },
          })),
          { statement: s.bank.essay.statement, type: QuestionType.ESSAY, points: 4, position: 3, answerKey: s.bank.essay.answerKey, rubric: s.bank.essay.rubric },
        ] },
      },
      include: { questions: { orderBy: { position: 'asc' }, include: { options: true } } },
    });
    assessmentCount++;
    if (plan.status !== AssessmentStatus.COMPLETED && plan.status !== AssessmentStatus.SENT_TO_SUPPORT) continue;

    const completed = plan.status === AssessmentStatus.COMPLETED;
    const roster = completed ? klass.students : klass.students.slice(0, Math.ceil(klass.students.length * 0.6));
    for (const [idx, student] of roster.entries()) {
      const skill = rand(); // proficiência do aluno
      const fullyGraded = completed || idx < 2;
      const lines: string[] = [];
      const answers = assessment.questions.map(q => {
        if (q.type === QuestionType.OBJECTIVE) {
          const correct = q.options.find(o => o.isCorrect)!.label!;
          const chosen = rand() < 0.35 + skill * 0.6 ? correct : pick(q.options.filter(o => !o.isCorrect)).label!;
          lines.push(`${q.position + 1}. Alternativa ${chosen}`);
          const score = chosen === correct ? 2 : 0;
          return { questionId: q.id, selectedOptionLabel: chosen, transcribedText: `Alternativa ${chosen}`, suggestedScore: score, awardedScore: fullyGraded ? score : null, confidence: 0.9 + rand() * 0.09, needsHumanReview: false };
        }
        const level = skill > 0.66 ? 0 : skill > 0.33 ? 1 : 2;
        const text = s.bank!.essay.answers[level];
        lines.push(`${q.position + 1}. ${text}`);
        const base = [4, 2.5, 1][level];
        const score = Math.max(0, Math.min(4, base + (rand() < 0.5 ? -0.5 : 0)));
        return {
          questionId: q.id, transcribedText: text, suggestedScore: null, confidence: 0.55 + rand() * 0.3,
          awardedScore: fullyGraded ? score : null, needsHumanReview: !fullyGraded,
          feedback: fullyGraded ? ['Resposta completa e bem fundamentada.', 'Resposta correta, porém incompleta em relação à rubrica.', 'Resposta superficial; revise o conteúdo do material.'][level] : null,
        };
      });
      const fileName = `fake-scan-${assessment.id}-${student.matriculation}.pdf`;
      await writePdf(fileName, 'PIAA · Prova respondida (digitalização)', `${assessment.title}\nAluno: ${student.name} · Matrícula ${student.matriculation}`, lines, 'Digitalização fictícia gerada para demonstração.');
      const submittedAt = daysAgo(plan.daysAgo - 7 - Math.floor(rand() * 3), 14);
      const reviewer = authorKey === 'gestor' || rand() < 0.3 ? people.gestor : author;
      const total = fullyGraded ? answers.reduce((sum, a) => sum + (a.awardedScore ?? 0), 0) : null;
      const submission = await prisma.submission.create({ data: {
        assessmentId: assessment.id, studentCode: student.matriculation, studentName: student.name,
        filePath: fileName, fileName: `prova-${student.matriculation}.pdf`, mimeType: 'application/pdf',
        status: fullyGraded ? SubmissionStatus.GRADED : SubmissionStatus.OCR_REVIEW,
        totalScore: total, transcriptionText: lines.join('\n'), processingEngine: 'tesseract.js (por)',
        processedAt: submittedAt, createdAt: submittedAt,
        answers: { create: answers.map(a => ({ ...a, reviewedById: fullyGraded ? reviewer.id : null, reviewedAt: fullyGraded ? daysAgo(plan.daysAgo - 12) : null })) },
      }, include: { answers: { include: { question: true } } } });
      submissionCount++; answerCount += answers.length;

      // Alterações de nota feitas pelo gestor (com histórico)
      if (completed && rand() < 0.22) {
        const essay = submission.answers.find(a => a.question.type === QuestionType.ESSAY)!;
        const oldScore = Number(essay.awardedScore);
        const newScore = Math.min(4, oldScore + 0.5);
        if (newScore !== oldScore) {
          await prisma.gradeChange.create({ data: { answerId: essay.id, oldScore, newScore, reason: pick(GRADE_REASONS), changedById: people.gestor.id, createdAt: daysAgo(plan.daysAgo - 15) } });
          await prisma.answer.update({ where: { id: essay.id }, data: { awardedScore: newScore, reviewedById: people.gestor.id } });
          await prisma.submission.update({ where: { id: submission.id }, data: { totalScore: Number(total) - oldScore + newScore } });
          gradeChangeCount++;
        }
      }
    }
  }

  await prisma.systemSetting.upsert({ where: { id: 'main' }, update: { updatedById: people.gestor.id }, create: { id: 'main', updatedById: people.gestor.id } });

  console.log(`Dados fictícios criados:
  usuários da equipe: ${STAFF.length + 1} (gestor: ${GESTOR.email})
  alunos: ${studentSeq}
  cursos: ${COURSES.length} · disciplinas: ${subjectIds.size} · materiais: ${materialCount}
  avaliações: ${assessmentCount} · digitalizações: ${submissionCount} · respostas: ${answerCount} · alterações de nota: ${gradeChangeCount}`);
}

main()
  .catch(error => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());

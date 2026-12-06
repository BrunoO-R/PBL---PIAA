import { z } from 'zod';

export const generatedQuestionSchema = z.object({
  statement: z.string().min(10).max(5000),
  type: z.enum(['OBJECTIVE', 'ESSAY']),
  points: z.number().positive().max(100),
  answerKey: z.string().nullable(),
  rubric: z.string().nullable(),
  options: z.array(z.object({ label: z.string().length(1), text: z.string().min(1), isCorrect: z.boolean() })).max(6),
});

const outputSchema = {
  type: 'object', additionalProperties: false,
  properties: { questions: { type: 'array', items: {
    type: 'object', additionalProperties: false,
    properties: {
      statement: { type: 'string' }, type: { type: 'string', enum: ['OBJECTIVE', 'ESSAY'] },
      points: { type: 'number' }, answerKey: { type: ['string', 'null'] }, rubric: { type: ['string', 'null'] },
      options: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { label: { type: 'string' }, text: { type: 'string' }, isCorrect: { type: 'boolean' } }, required: ['label', 'text', 'isCorrect'] } },
    }, required: ['statement', 'type', 'points', 'answerKey', 'rubric', 'options'],
  } } }, required: ['questions'],
} as const;

export async function generateQuestionsFromMaterials(args: {
  model: string; apiKey: string; title: string; semester: string; course: string; subject: string;
  objectiveCount: number; essayCount: number; sources: { title: string; text: string }[];
}) {
  const material = args.sources.map((source, index) => `FONTE ${index + 1}: ${source.title}\n${source.text}`).join('\n\n');
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', headers: { Authorization: `Bearer ${args.apiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({
      model: args.model, store: false,
      instructions: 'Você é um assistente de elaboração de avaliações. Gere questões em português exclusivamente com base nas fontes fornecidas. Não invente conteúdo fora das fontes. Objetivas devem ter exatamente quatro alternativas A-D e apenas uma correta. Discursivas devem vir sem alternativas, com critérios de correção em rubric. Distribua pontos de forma coerente. A prova será revisada pelo docente antes de uso.',
      input: `Crie uma avaliação intitulada "${args.title}" para ${args.subject} (${args.course}), semestre ${args.semester}. Gere ${args.objectiveCount} questões objetivas e ${args.essayCount} discursivas.\n\n${material}`,
      text: { format: { type: 'json_schema', name: 'assessment_questions', strict: true, schema: outputSchema } },
    }),
  });
  if (!response.ok) throw new Error(`O provedor de IA respondeu com status ${response.status}.`);
  const data = await response.json() as { output_text?: string };
  if (!data.output_text) throw new Error('O provedor não retornou questões estruturadas.');
  const parsed = z.object({ questions: z.array(generatedQuestionSchema).min(1) }).parse(JSON.parse(data.output_text));
  const objectives = parsed.questions.filter(question => question.type === 'OBJECTIVE');
  const essays = parsed.questions.filter(question => question.type === 'ESSAY');
  if (objectives.length !== args.objectiveCount || essays.length !== args.essayCount) throw new Error('A geração retornou quantidade diferente da solicitada. Tente novamente.');
  for (const question of objectives) if (question.options.length !== 4 || question.options.filter(option => option.isCorrect).length !== 1) throw new Error('Uma questão objetiva retornou alternativas ou gabarito inválidos. Tente novamente.');
  for (const question of essays) if (question.options.length !== 0) throw new Error('Uma questão discursiva retornou alternativas inválidas. Tente novamente.');
  return parsed.questions;
}

const gradingSchema = {
  type: 'object', additionalProperties: false, properties: { answers: { type: 'array', items: {
    type: 'object', additionalProperties: false, properties: {
      answerId: { type: 'string' }, suggestedScore: { type: 'number' }, feedback: { type: 'string' },
      confidence: { type: 'number' }, selectedOptionLabel: { type: ['string', 'null'] },
    }, required: ['answerId', 'suggestedScore', 'feedback', 'confidence', 'selectedOptionLabel'],
  } } }, required: ['answers'],
} as const;

export async function suggestAnswerGrades(args: { model: string; apiKey: string; answers: {
  id: string; statement: string; type: string; points: number; answerKey: string | null; rubric: string | null;
  options: { label: string | null; text: string }[]; transcribedText: string;
}[] }) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST', headers: { Authorization: `Bearer ${args.apiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({ model: args.model, store: false,
      instructions: 'Avalie somente as respostas transcritas fornecidas e use o gabarito ou rubrica correspondente. Sugira uma nota entre zero e o máximo de pontos, uma justificativa curta e confiança entre 0 e 1. Em questões objetivas, selecione o rótulo da alternativa apenas se a resposta permitir identificá-lo; caso contrário use null. Isto é apoio ao professor: nunca apresente a nota como decisão final.',
      input: JSON.stringify(args.answers.map(answer => ({ ...answer, options: answer.options.map((option, index) => ({ label: option.label || String.fromCharCode(65 + index), text: option.text })) }))),
      text: { format: { type: 'json_schema', name: 'grading_suggestions', strict: true, schema: gradingSchema } },
    }),
  });
  if (!response.ok) throw new Error(`O provedor de IA respondeu com status ${response.status}.`);
  const data = await response.json() as { output_text?: string };
  if (!data.output_text) throw new Error('O provedor não retornou sugestões estruturadas.');
  return z.object({ answers: z.array(z.object({ answerId: z.string(), suggestedScore: z.number().min(0), feedback: z.string(), confidence: z.number().min(0).max(1), selectedOptionLabel: z.string().nullable() })) }).parse(JSON.parse(data.output_text)).answers;
}

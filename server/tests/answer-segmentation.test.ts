import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { segmentAnswersByQuestion } from '../src/services/answer-segmentation.js';

describe('segmentAnswersByQuestion', () => {
  const questions = [
    { id: 'q1', statement: 'Qual é a função do feedback em um sistema?', position: 0 },
    { id: 'q2', statement: 'Explique a diferença entre limite do sistema e ambiente.', position: 1 },
  ];

  it('separa respostas numeradas com marcadores 1. e 2.', () => {
    const text = `
1. Resposta: B. O feedback compara resultados com objetivos.
2. O limite define a fronteira interna; o ambiente reúne fatores externos.
`;
    const segmented = segmentAnswersByQuestion(text, questions);
    assert.match(segmented.q1, /Resposta: B/);
    assert.match(segmented.q2, /fronteira interna/);
  });

  it('prioriza marcadores explicitos Resposta N: e remove enunciado impresso', () => {
    const text = `
Resposta 1: Qual é a função do feedback em um sistema? Alternativa B
Resposta 2: Limite é interno e ambiente é externo.
`;
    const segmented = segmentAnswersByQuestion(text, questions);
    assert.equal(segmented.q1, 'Alternativa B');
    assert.equal(segmented.q2, 'Limite é interno e ambiente é externo.');
  });

  it('atribui todo o texto quando a prova tem apenas uma questao', () => {
    const single = [{ id: 'only', statement: 'Defina requisito funcional.', position: 0 }];
    const segmented = segmentAnswersByQuestion('Defina requisito funcional.: Descreve um comportamento do sistema.', single);
    assert.equal(segmented.only, 'Descreve um comportamento do sistema.');
  });
});

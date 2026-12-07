import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { detectMarkedOption, evaluateObjectiveAnswer } from '../src/services/option-detection.js';

describe('option-detection', () => {
  const question = {
    points: 2.5,
    answerKey: 'B',
    options: [
      { label: 'A', isCorrect: false },
      { label: 'B', isCorrect: true },
      { label: 'C', isCorrect: false },
      { label: 'D', isCorrect: false },
    ],
  };

  it('detecta marcacoes comuns do OCR em portugues', () => {
    assert.equal(detectMarkedOption('Resposta marcada: C'), 'C');
    assert.equal(detectMarkedOption('B) Resposta marcada'), 'B');
    assert.equal(detectMarkedOption('Marcou a alternativa D na folha'), 'D');
    assert.equal(detectMarkedOption('(A)'), 'A');
    assert.equal(detectMarkedOption('Texto discursivo sem letra isolada'), null);
  });

  it('calcula pontuacao total para alternativa correta, zero para incorreta e null quando indefinida', () => {
    const hit = evaluateObjectiveAnswer('Alternativa: B', question);
    assert.equal(hit.selectedOptionLabel, 'B');
    assert.equal(hit.suggestedScore, 2.5);

    const miss = evaluateObjectiveAnswer('Alternativa: D', question);
    assert.equal(miss.selectedOptionLabel, 'D');
    assert.equal(miss.suggestedScore, 0);

    const blank = evaluateObjectiveAnswer('', question);
    assert.equal(blank.selectedOptionLabel, null);
    assert.equal(blank.suggestedScore, null);
  });
});

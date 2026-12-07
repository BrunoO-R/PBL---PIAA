import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseAssessmentText } from '../src/services/assessment-import.js';

describe('parseAssessmentText', () => {
  it('extrai questoes objetivas, discursivas e bloco de gabarito', () => {
    const sample = `
1. Qual alternativa descreve um sistema de informação?
A) Apenas computadores físicos.
B) Conjunto integrado de pessoas, processos, dados e tecnologia.
C) Somente cabos de rede.
D) Nenhuma das anteriores.

2. Explique a importância de testes automatizados em projetos acadêmicos.

Gabarito: 1-B
`;
    const parsed = parseAssessmentText(sample);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].type, 'OBJECTIVE');
    assert.equal(parsed[0].answerKey, 'B');
    assert.equal(parsed[0].options.B, 'Conjunto integrado de pessoas, processos, dados e tecnologia.');
    assert.equal(parsed[1].type, 'ESSAY');
    assert.match(parsed[1].statement, /importância de testes automatizados/);
  });

  it('ignora linhas curtas inválidas e aceita formato Questão N:', () => {
    const sample = `
Questão 1: Descreva o papel do feedback no controle de qualidade de sistemas.
Questão 2: Curta
`;
    const parsed = parseAssessmentText(sample);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].type, 'ESSAY');
  });
});

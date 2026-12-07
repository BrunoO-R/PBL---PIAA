import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { maskStudentPii } from '../src/services/pii-masking.js';

describe('maskStudentPii (OCR-08)', () => {
  it('remove nome, matricula, CPF, email e telefone antes de envio externo', () => {
    const raw =
      'Aluno: Carlos Eduardo Almeida - Matrícula 20261099 - CPF 123.456.789-00 - carlos@univc.br - (27) 99888-7766. O feedback corrige desvios.';
    const masked = maskStudentPii(raw, {
      studentName: 'Carlos Eduardo Almeida',
      studentCode: '20261099',
    });
    assert.ok(!masked.includes('Carlos'));
    assert.ok(!masked.includes('Almeida'));
    assert.ok(!masked.includes('20261099'));
    assert.ok(!masked.includes('123.456.789-00'));
    assert.ok(!masked.includes('carlos@univc.br'));
    assert.ok(!masked.includes('99888-7766'));
    assert.match(masked, /O feedback corrige desvios\./);
  });
});

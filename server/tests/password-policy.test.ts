import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validatePassword } from '../src/services/password-policy.js';

describe('password-policy (SEG-04)', () => {
  it('exige minimo de 10 caracteres e rejeita senhas comuns', () => {
    assert.equal(validatePassword('curta').ok, false);
    assert.equal(validatePassword('Teste123').ok, false);
    assert.equal(validatePassword('password123').ok, false);
    assert.equal(validatePassword('SenhaForte!2026').ok, true);
  });
});

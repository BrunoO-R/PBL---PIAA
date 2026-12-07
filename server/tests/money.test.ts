import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { moneySum, serializeMoney, toMoney } from '../src/lib/money.js';

describe('money helpers (RN-11)', () => {
  it('soma notas em Decimal sem erro de ponto flutuante', () => {
    assert.equal(moneySum([0.1, 0.2]), 0.3);
    assert.equal(toMoney(new Prisma.Decimal('6.999')), 7);
    assert.deepEqual(serializeMoney({ points: new Prisma.Decimal('2.50'), nested: { totalScore: new Prisma.Decimal('8.00') } }), {
      points: 2.5,
      nested: { totalScore: 8 },
    });
  });
});

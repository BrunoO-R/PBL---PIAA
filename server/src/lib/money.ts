import { Prisma } from '@prisma/client';

export function toMoney(value: Prisma.Decimal | number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return null;
  return Number(numeric.toFixed(2));
}

export function moneySum(values: Array<Prisma.Decimal | number | string | null | undefined>): number {
  let sum = new Prisma.Decimal(0);
  for (const value of values) {
    sum = sum.plus(toMoney(value) ?? 0);
  }
  return Number(sum.toFixed(2));
}

export function serializeMoney<T>(data: T): T {
  if (data === null || data === undefined) return data;
  if (Prisma.Decimal.isDecimal(data)) {
    return Number((data as Prisma.Decimal).toFixed(2)) as T;
  }
  if (Array.isArray(data)) {
    return data.map(item => serializeMoney(item)) as T;
  }
  if (typeof data === 'object') {
    const output: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      output[key] = serializeMoney(value);
    }
    return output as T;
  }
  return data;
}

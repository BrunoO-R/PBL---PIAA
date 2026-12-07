function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function maskStudentPii(
  text: string,
  student: { studentName?: string | null; studentCode?: string | null },
): string {
  if (!text) return text;
  let masked = text;

  const code = student.studentCode?.trim();
  if (code && code.length >= 3) {
    masked = masked.replace(new RegExp(escapeRegExp(code), 'gi'), '[ALUNO]');
  }

  const fullName = student.studentName?.trim();
  if (fullName && fullName.length >= 3) {
    masked = masked.replace(new RegExp(escapeRegExp(fullName), 'gi'), '[ALUNO]');
    const stopWords = new Set(['para', 'como', 'pelo', 'pela', 'aluno', 'teste', 'demonstracao', 'ficticio']);
    for (const token of fullName.split(/\s+/)) {
      const clean = token.replace(/[^\p{L}]/gu, '');
      const normalized = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (clean.length >= 4 && !stopWords.has(normalized)) {
        masked = masked.replace(new RegExp(`\\b${escapeRegExp(clean)}\\b`, 'gi'), '[ALUNO]');
      }
    }
  }

  masked = masked.replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[CPF]');
  masked = masked.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]');
  masked = masked.replace(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?9?\d{4}[-\s]\d{4}\b/g, '[TELEFONE]');

  return masked;
}
